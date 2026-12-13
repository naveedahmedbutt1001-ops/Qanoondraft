import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { decryptJson, encryptJson, keyring } from "@/lib/crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { assemble, validateForm, type DocumentBlock, type DocumentModel, type FormData, type Lang, type ValidationError } from "@/lib/engine";
import { renderDocx } from "@/lib/engine/render/docx";
import { renderHtml, type PaperLayout } from "@/lib/engine/render/html";
import { renderPdf } from "@/lib/engine/render/pdf";
import { loadDefinition, type LoadedTemplate } from "@/lib/templates/load";
import { pdfEngine, renderFonts } from "./render-config";
import { logger } from "@/lib/logger";

/* ------------------------------------------------------------------ */
/* Encryption of stored answers (bound to the owner's user id)         */
/* ------------------------------------------------------------------ */

const ring = () => keyring(env().FORM_DATA_KEY, env().FORM_DATA_KEY_PREVIOUS || undefined);
export const sealFormData = (userId: string, data: FormData) => encryptJson(data, ring(), userId);
export const openFormData = (userId: string, cipher: string) => decryptJson<FormData>(cipher, ring(), userId);

const MAX_FORM_BYTES = 200_000;
const tooLarge = (d: unknown) => JSON.stringify(d).length > MAX_FORM_BYTES;

/* ------------------------------------------------------------------ */
/* Drafts (written with the user's own client: RLS applies)            */
/* ------------------------------------------------------------------ */

export async function saveDraft(db: SupabaseClient, userId: string, input: {
  draftId?: string | null; versionId: string; documentId: string; title: string; data: FormData; step: number;
}): Promise<string> {
  if (tooLarge(input.data)) throw new Error("Form is too large");
  const row = {
    user_id: userId, template_version_id: input.versionId, legal_document_id: input.documentId,
    title: input.title.slice(0, 200), form_data_ciphertext: sealFormData(userId, input.data),
    current_step: Math.max(0, Math.min(input.step, 50)),
  };
  if (input.draftId) {
    const { data, error } = await db.from("saved_drafts").update(row).eq("id", input.draftId).eq("user_id", userId).select("id").single();
    if (!error && data) return data.id;
  }
  const { data, error } = await db.from("saved_drafts").insert(row).select("id").single();
  if (error || !data) throw new Error(`Could not save draft: ${error?.message}`);
  return data.id;
}

export async function loadDraft(db: SupabaseClient, userId: string, draftId: string) {
  const { data } = await db.from("saved_drafts").select("id,template_version_id,legal_document_id,title,form_data_ciphertext,current_step")
    .eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (!data) return null;
  return { ...data, data: openFormData(userId, data.form_data_ciphertext) };
}

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

export type GenerateResult =
  | { ok: true; documentIds: string[] }
  | { ok: false; reason: "not_entitled" | "not_published" | "invalid" | "failed"; errors?: ValidationError[]; message?: string };

export function fileTitle(tpl: LoadedTemplate, data: FormData, lang: Lang) {
  const who = typeof data.principal_name === "string" ? data.principal_name
    : Object.entries(data).find(([k, v]) => /(_|^)name$/.test(k) && typeof v === "string")?.[1];
  const base = tpl.documentName[lang === "ur" ? "ur" : "en"];
  return `${base}${who ? ` — ${who}` : ""}`.slice(0, 200);
}

/**
 * Validate → assemble → render DOCX + PDF → store privately → record.
 * The row is inserted first (the database re-checks entitlement and that the
 * version is published), then files are uploaded; on any failure the row and
 * any uploaded files are removed so history never shows a broken document.
 */
export async function generateDocuments(userDb: SupabaseClient, userId: string, input: {
  versionId: string; data: FormData; languages: Lang[]; draftId?: string | null;
}): Promise<GenerateResult> {
  // The database re-checks this on insert (category-aware entitlement trigger).
  const { data: entitled } = await userDb.rpc("my_subscription_active");
  if (!entitled) return { ok: false, reason: "not_entitled" };

  const tpl = await loadDefinition(userDb, input.versionId);
  if (!tpl || tpl.status !== "published") return { ok: false, reason: "not_published" };
  if (tooLarge(input.data)) return { ok: false, reason: "invalid", message: "Form is too large" };

  const v = validateForm(tpl, input.data);
  if (!v.ok) return { ok: false, reason: "invalid", errors: v.errors };

  const languages = [...new Set(input.languages)].filter((l) => tpl.languages.includes(l));
  if (!languages.length) return { ok: false, reason: "invalid", message: "Choose a language" };

  const admin = supabaseAdmin();
  const bucket = env().DOCUMENTS_BUCKET;
  const fonts = await renderFonts();
  const ids: string[] = [];
  const uploaded: string[] = [];

  try {
    for (const lang of languages) {
      const model = assemble(tpl, v.clean, lang);
      // The Word file never depends on the PDF engine. If the PDF service is down
      // or not configured, the user still gets the DOCX and can print to PDF.
      const [docx, pdf] = await Promise.all([
        renderDocx(model, fonts.docx),
        pdfEngine().then((eng) => renderPdf(model, eng, fonts.html)).catch((err) => {
          logger.error("documents.pdf_unavailable", { version: tpl.versionId, error: String(err) });
          return null;
        }),
      ]);
      const { data: row, error } = await admin.from("generated_documents").insert({
        user_id: userId, template_version_id: tpl.versionId, legal_document_id: tpl.documentId, language: lang,
        title: fileTitle(tpl, v.clean, lang), form_data_ciphertext: sealFormData(userId, v.clean),
      }).select("id").single();
      if (error || !row) {
        if (error?.message.includes("NO_ACTIVE_SUBSCRIPTION")) return { ok: false, reason: "not_entitled", message: "Your plan doesn't include this document. See Subscription for plans that do." };
        throw new Error(error?.message ?? "insert failed");
      }
      ids.push(row.id);

      const base = `${userId}/${row.id}`;
      const files: [string, Uint8Array | Buffer, string][] = [
        ["document.docx", docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
      ];
      if (pdf) files.unshift(["document.pdf", pdf, "application/pdf"]);
      for (const [name, bytes, type] of files) {
        const { error: upErr } = await admin.storage.from(bucket).upload(`${base}/${name}`, bytes, { contentType: type, upsert: false });
        if (upErr) throw new Error(`upload failed: ${upErr.message}`);
        uploaded.push(`${base}/${name}`);
      }
      await admin.from("generated_documents")
        .update({ storage_path_pdf: pdf ? `${base}/document.pdf` : null, storage_path_docx: `${base}/document.docx` }).eq("id", row.id);
    }
  } catch (e) {
    logger.error("documents.generate_failed", { version: tpl.versionId, error: String(e) });
    if (uploaded.length) await admin.storage.from(bucket).remove(uploaded);
    if (ids.length) await admin.from("generated_documents").delete().in("id", ids);
    return { ok: false, reason: "failed", message: "We couldn't generate your document. Please try again." };
  }

  if (input.draftId) await userDb.from("saved_drafts").delete().eq("id", input.draftId).eq("user_id", userId);
  await admin.from("audit_logs").insert({
    actor_id: userId, action: "document.generated", entity_type: "generated_document", entity_id: ids.join(","),
    metadata: { version: tpl.versionId, languages },
  });
  return { ok: true, documentIds: ids };
}

/* ------------------------------------------------------------------ */
/* History: read, download, duplicate, delete                          */
/* ------------------------------------------------------------------ */

export async function getOwnedDocument(userDb: SupabaseClient, userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await userDb.from("generated_documents")
    .select("id,title,language,created_at,template_version_id,legal_document_id,form_data_ciphertext,storage_path_pdf,storage_path_docx,content_blocks,revision,revised_at,revised_by_review,original_storage_path_pdf,original_storage_path_docx,source,ai_blocks,category_id,legal_documents(slug,name_en,name_ur,stamp_paper_minor),document_categories(name_en)")
    .eq("id", id).eq("user_id", userId).is("deleted_at", null).maybeSingle();
  return data;
}

type DocRow = {
  user_id?: string; template_version_id: string | null; form_data_ciphertext: string; language: string; created_at: string;
  content_blocks?: unknown; source?: string | null; ai_blocks?: unknown;
};

const AI_FOOTER: Record<Lang, string> = {
  en: "AI-GENERATED DRAFT — written by an AI tool from your description and NOT reviewed by a lawyer. Have it checked by your own advocate before signing, stamping, registering or filing.",
  ur: "مصنوعی ذہانت سے تیار کردہ مسودہ — آپ کی تفصیل سے AI نے لکھا، کسی وکیل نے جائزہ نہیں لیا۔ دستخط، اسٹامپ، رجسٹریشن یا عدالت میں جمع کرانے سے پہلے اپنے وکیل سے جائزہ لازماً کروائیں۔",
};

/** Model for a document drafted by AI (no template behind it). */
export function aiModel(doc: { language: string; created_at: string; ai_blocks?: unknown; title?: string }): DocumentModel {
  const lang = (doc.language === "ur" ? "ur" : "en") as Lang;
  const blocks = (Array.isArray(doc.ai_blocks) ? doc.ai_blocks : []) as DocumentBlock[];
  return {
    lang, dir: lang === "ur" ? "rtl" : "ltr", title: blocks.find((b) => b.kind === "title")?.text ?? doc.title ?? "Draft", blocks,
    footerNote: AI_FOOTER[lang], meta: { versionId: "ai", versionNumber: 0, jurisdiction: "federal", generatedAt: doc.created_at },
  };
}

/**
 * The document as it currently reads: rebuilt from the stored answers and the exact
 * template version used, with the lawyer's wording changes (content_blocks) if any.
 */
export async function documentModel(db: SupabaseClient, userId: string, doc: DocRow): Promise<{ model: DocumentModel; original: DocumentBlock[] } | null> {
  if (doc.source === "ai") {
    const model = aiModel(doc);
    const original = model.blocks;
    if (Array.isArray(doc.content_blocks)) model.blocks = doc.content_blocks as DocumentBlock[];
    return { model, original };
  }
  if (!doc.template_version_id) return null;
  const tpl = await loadDefinition(db, doc.template_version_id);
  if (!tpl) return null;
  const model = assemble(tpl, openFormData(userId, doc.form_data_ciphertext), doc.language as Lang, new Date(doc.created_at));
  const original = model.blocks;
  if (Array.isArray(doc.content_blocks)) model.blocks = doc.content_blocks as DocumentBlock[];
  return { model, original };
}

/** Print HTML of the document as it currently reads, laid out for the chosen paper. */
export async function previewHtml(userDb: SupabaseClient, userId: string, id: string, paper: PaperLayout = "stamp-legal") {
  const doc = await getOwnedDocument(userDb, userId, id);
  if (!doc) return null;
  const m = await documentModel(userDb, userId, doc);
  return m ? renderHtml(m.model, { ...(await renderFonts()).html, paper }) : null;
}

/** Word file of the document as it currently reads, laid out for the chosen paper (made on request). */
export async function wordFile(userDb: SupabaseClient, userId: string, id: string, paper: PaperLayout = "stamp-legal") {
  const doc = await getOwnedDocument(userDb, userId, id);
  if (!doc) return null;
  const m = await documentModel(userDb, userId, doc);
  if (!m) return null;
  return { title: doc.title as string, bytes: await renderDocx(m.model, { ...(await renderFonts()).docx, paper }) };
}

/**
 * Save new wording as the document's current revision: render fresh PDF/Word files,
 * keep the very first files as the original, and remove the previous revision's files.
 * Service role only; callers must have authorised the change.
 */
export async function saveRevision(docId: string, blocks: DocumentBlock[] | null, reviewId: string | null): Promise<{ ok: boolean; revision?: number }> {
  const admin = supabaseAdmin();
  const bucket = env().DOCUMENTS_BUCKET;
  const { data: doc } = await admin.from("generated_documents")
    .select("id,user_id,template_version_id,form_data_ciphertext,language,created_at,content_blocks,revision,storage_path_pdf,storage_path_docx,original_storage_path_pdf,original_storage_path_docx,source,ai_blocks")
    .eq("id", docId).maybeSingle();
  if (!doc) return { ok: false };
  const origPdf = doc.original_storage_path_pdf ?? doc.storage_path_pdf;
  const origDocx = doc.original_storage_path_docx ?? doc.storage_path_docx;
  const previous = [doc.storage_path_pdf, doc.storage_path_docx].filter((p) => p && p !== origPdf && p !== origDocx) as string[];
  const revision = (doc.revision ?? 0) + 1;

  if (blocks === null) {
    // Back to the original wording and files.
    await admin.from("generated_documents").update({
      content_blocks: null, revision, revised_at: new Date().toISOString(), revised_by_review: null,
      storage_path_pdf: origPdf, storage_path_docx: origDocx, original_storage_path_pdf: origPdf, original_storage_path_docx: origDocx,
    }).eq("id", docId);
    if (previous.length) await admin.storage.from(bucket).remove(previous);
    return { ok: true, revision };
  }

  const m = await documentModel(admin, doc.user_id, { ...doc, content_blocks: null });
  if (!m) return { ok: false };
  const model: DocumentModel = { ...m.model, blocks, title: blocks.find((b) => b.kind === "title")?.text ?? m.model.title };
  const fonts = await renderFonts();
  const [docx, pdf] = await Promise.all([
    renderDocx(model, fonts.docx),
    pdfEngine().then((eng) => renderPdf(model, eng, fonts.html)).catch((err) => { logger.error("documents.pdf_unavailable", { error: String(err) }); return null; }),
  ]);
  const base = `${doc.user_id}/${doc.id}/r${revision}`;
  const up = async (name: string, bytes: Uint8Array | Buffer, type: string) => {
    const { error } = await admin.storage.from(bucket).upload(`${base}/${name}`, bytes, { contentType: type, upsert: true });
    if (error) throw new Error(error.message);
    return `${base}/${name}`;
  };
  try {
    const docxPath = await up("document.docx", docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const pdfPath = pdf ? await up("document.pdf", pdf, "application/pdf") : null;
    await admin.from("generated_documents").update({
      content_blocks: blocks, revision, revised_at: new Date().toISOString(), revised_by_review: reviewId,
      storage_path_pdf: pdfPath, storage_path_docx: docxPath, original_storage_path_pdf: origPdf, original_storage_path_docx: origDocx,
    }).eq("id", docId);
  } catch (e) {
    logger.error("documents.revision_failed", { error: String(e) });
    return { ok: false };
  }
  if (previous.length) await admin.storage.from(bucket).remove(previous);
  return { ok: true, revision };
}

export async function downloadFile(userDb: SupabaseClient, userId: string, id: string, format: "pdf" | "docx") {
  const doc = await getOwnedDocument(userDb, userId, id);   // ownership enforced by RLS + explicit filter
  const path = format === "pdf" ? doc?.storage_path_pdf : doc?.storage_path_docx;
  if (!doc || !path) return null;
  const { data, error } = await supabaseAdmin().storage.from(env().DOCUMENTS_BUCKET).download(path);
  if (error || !data) return null;
  return { title: doc.title, bytes: new Uint8Array(await data.arrayBuffer()) };
}

/** Duplicate into a new draft on the CURRENT published version of the same template. */
export async function duplicateToDraft(userDb: SupabaseClient, userId: string, id: string) {
  const doc = await getOwnedDocument(userDb, userId, id);
  if (!doc || !doc.template_version_id) return null;
  const { data: v } = await supabaseAdmin().from("template_versions").select("template_id").eq("id", doc.template_version_id).single();
  const { data: t } = await supabaseAdmin().from("document_templates").select("published_version_id").eq("id", v?.template_id).single();
  const target = t?.published_version_id ?? doc.template_version_id;
  const draftId = await saveDraft(userDb, userId, {
    versionId: target, documentId: doc.legal_document_id, title: `Copy of ${doc.title}`.slice(0, 200),
    data: openFormData(userId, doc.form_data_ciphertext), step: 0,
  });
  const slug = (doc.legal_documents as unknown as { slug: string }).slug;
  return { draftId, versionId: target, slug };
}

export async function deleteDocument(userDb: SupabaseClient, userId: string, id: string) {
  const doc = await getOwnedDocument(userDb, userId, id);
  if (!doc) return false;
  // Hard delete: files first, then the row (with its encrypted answers).
  // Ownership was verified above through the user's RLS-scoped client.
  const admin = supabaseAdmin();
  const paths = [...new Set([doc.storage_path_pdf, doc.storage_path_docx, doc.original_storage_path_pdf, doc.original_storage_path_docx].filter(Boolean) as string[])];
  if (paths.length) {
    const { error: rmErr } = await admin.storage.from(env().DOCUMENTS_BUCKET).remove(paths);
    if (rmErr) return false;
  }
  const { error } = await admin.from("generated_documents").delete().eq("id", id).eq("user_id", userId);
  if (error) return false;
  await supabaseAdmin().from("audit_logs").insert({ actor_id: userId, action: "document.deleted", entity_type: "generated_document", entity_id: id });
  return true;
}
