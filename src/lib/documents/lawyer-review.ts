import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/server";
import { lawyerRequestEmail, reviewDecisionEmail, sendEmail } from "@/lib/email";
import { documentModel, downloadFile, getOwnedDocument, saveRevision } from "./service";
import type { DocumentBlock } from "@/lib/engine";
import { applyEdits, sanitizeWork, summary, type ReviewWork } from "@/lib/review/edits";
import { logger } from "@/lib/logger";

/**
 * Optional review by the user's own lawyer.
 * The secret token goes only into the emailed link; the database stores its
 * SHA-256 hash, so a database leak does not expose working links.
 */
export const LINK_DAYS = 14;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const fmt = (d: Date) => new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(d);

export async function requestLawyerReview(userDb: SupabaseClient, user: { id: string; name: string; email: string }, input: {
  documentId: string; lawyerName: string; lawyerEmail: string; lawyerPhone?: string; message?: string;
}): Promise<{ ok: true; emailed: boolean } | { ok: false; error: string }> {
  const doc = await getOwnedDocument(userDb, user.id, input.documentId);
  if (!doc) return { ok: false, error: "Document not found." };
  const admin = supabaseAdmin();

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + LINK_DAYS * 86_400_000);
  const { data: link, error } = await admin.from("document_review_links").insert({
    document_id: doc.id, user_id: user.id, token_hash: hash(token), lawyer_name: input.lawyerName.trim(),
    lawyer_email: input.lawyerEmail.trim().toLowerCase(), lawyer_phone: input.lawyerPhone?.trim() || null,
    message: input.message?.trim() || null, expires_at: expires.toISOString(),
  }).select("id").single();
  if (error || !link) return { ok: false, error: "Could not create the review request." };

  const pdf = await downloadFile(userDb, user.id, doc.id, "pdf");
  const word = pdf ? null : await downloadFile(userDb, user.id, doc.id, "docx");   // no PDF stored: attach the Word file
  const url = `${env().NEXT_PUBLIC_APP_URL}/lawyer-review/${token}`;
  const mail = lawyerRequestEmail({ lawyerName: input.lawyerName, clientName: user.name, documentTitle: doc.title, link: url, expires: fmt(expires), message: input.message });
  const sent = await sendEmail({
    to: input.lawyerEmail, replyTo: user.email, ...mail,
    attachments: pdf ? [{ filename: "draft.pdf", content: pdf.bytes }] : word ? [{ filename: "draft.docx", content: word.bytes }] : undefined,
  });
  await admin.from("document_review_links").update(sent.ok ? { email_sent_at: new Date().toISOString() } : { email_error: sent.error.slice(0, 500) }).eq("id", link.id);
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "lawyer_review.requested", entity_type: "generated_document", entity_id: doc.id, metadata: { link: link.id, emailed: sent.ok } });
  if (!sent.ok) {
    logger.error("lawyer_review.email_failed", { error: sent.error });
    return { ok: false, error: "We couldn't send the email to your lawyer. Please check the address and try again." };
  }
  return { ok: true, emailed: true };
}

export async function revokeReviewLink(userDb: SupabaseClient, userId: string, linkId: string) {
  // Reviews by our own lawyers are paid orders: they can't be withdrawn here.
  const { data } = await userDb.from("document_review_links").select("id").eq("id", linkId).eq("user_id", userId).eq("paid_review", false).maybeSingle();
  if (!data) return false;
  await supabaseAdmin().from("document_review_links").update({ revoked_at: new Date().toISOString() }).eq("id", linkId).is("decided_at", null);
  return true;
}

/* ------------------------------------------------------------------ */
/* Lawyer side (no account): everything keyed by the token            */
/* ------------------------------------------------------------------ */

export type LinkState = "active" | "expired" | "revoked" | "decided";

export async function resolveLink(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const admin = supabaseAdmin();
  const { data: link } = await admin.from("document_review_links")
    .select("id,document_id,user_id,lawyer_name,lawyer_email,lawyer_phone,message,expires_at,revoked_at,decided_at,first_viewed_at,view_count,work,work_saved_at")
    .eq("token_hash", hash(token)).maybeSingle();
  if (!link) return null;
  const state: LinkState = link.decided_at ? "decided" : link.revoked_at ? "revoked" : new Date(link.expires_at) < new Date() ? "expired" : "active";
  return { link, state };
}

/** The document's paragraphs as they currently read (with any earlier lawyer revision). */
async function currentBlocks(documentId: string): Promise<{ doc: { id: string; title: string; language: string; user_id: string }; blocks: DocumentBlock[]; dir: "ltr" | "rtl" } | null> {
  const admin = supabaseAdmin();
  const { data: doc } = await admin.from("generated_documents")
    .select("id,title,language,created_at,template_version_id,form_data_ciphertext,user_id,content_blocks,source,ai_blocks").eq("id", documentId).maybeSingle();
  if (!doc) return null;
  const m = await documentModel(admin, doc.user_id, doc);
  if (!m) return null;
  return { doc, blocks: m.model.blocks, dir: m.model.dir };
}

export async function lawyerView(token: string) {
  const r = await resolveLink(token);
  if (!r) return null;
  const admin = supabaseAdmin();
  const [cur, { data: owner }, { data: decision }] = await Promise.all([
    currentBlocks(r.link.document_id),
    admin.from("user_profiles").select("full_name").eq("id", r.link.user_id).maybeSingle(),
    admin.from("document_lawyer_reviews").select("decision,comments,created_at,lawyer_name,edits,annotations").eq("link_id", r.link.id).maybeSingle(),
  ]);
  if (!cur) return null;
  if (r.state === "active") {
    await admin.from("document_review_links").update({
      view_count: r.link.view_count + 1, first_viewed_at: r.link.first_viewed_at ?? new Date().toISOString(),
    }).eq("id", r.link.id);
  }
  const visible = r.state === "active" || r.state === "decided";
  return {
    state: r.state, link: r.link, clientName: owner?.full_name ?? "Your client", decision,
    doc: { id: cur.doc.id, title: cur.doc.title, language: cur.doc.language },
    blocks: visible ? cur.blocks : [], dir: cur.dir,
    work: r.state === "active" ? ((r.link.work as ReviewWork | null) ?? null) : null,
  };
}

/** Autosave of the lawyer's work in progress (also shown to the client as "changes so far"). */
export async function saveLawyerWork(token: string, raw: unknown): Promise<{ ok: true; savedAt: string } | { ok: false; error: string }> {
  const r = await resolveLink(token);
  if (!r || r.state !== "active") return { ok: false, error: "This review link is no longer active." };
  const cur = await currentBlocks(r.link.document_id);
  if (!cur) return { ok: false, error: "Document not found." };
  const w = sanitizeWork(cur.blocks, raw);
  if (!w.ok) return w;
  const savedAt = new Date().toISOString();
  await supabaseAdmin().from("document_review_links").update({ work: w.work, work_saved_at: savedAt }).eq("id", r.link.id).is("decided_at", null);
  return { ok: true, savedAt };
}

export async function lawyerDownload(token: string, format: "pdf" | "docx") {
  const r = await resolveLink(token);
  if (!r || r.state === "expired" || r.state === "revoked") return null;
  const { data: doc } = await supabaseAdmin().from("generated_documents").select("title,storage_path_pdf,storage_path_docx").eq("id", r.link.document_id).maybeSingle();
  const path = format === "pdf" ? doc?.storage_path_pdf : doc?.storage_path_docx;
  if (!doc || !path) return null;
  const { data } = await supabaseAdmin().storage.from(env().DOCUMENTS_BUCKET).download(path);
  return data ? { title: doc.title, bytes: new Uint8Array(await data.arrayBuffer()) } : null;
}

export async function recordLawyerDecision(token: string, input: {
  lawyerName: string; enrolment?: string; decision: "approved" | "changes_requested"; work: unknown;
}): Promise<{ ok: true; applied: number } | { ok: false; error: string }> {
  const r = await resolveLink(token);
  if (!r) return { ok: false, error: "This review link is not valid." };
  if (r.state !== "active") return { ok: false, error: r.state === "decided" ? "A decision has already been recorded for this request." : `This review link has ${r.state === "expired" ? "expired" : "been withdrawn"}.` };
  const cur = await currentBlocks(r.link.document_id);
  if (!cur) return { ok: false, error: "Document not found." };
  const w = sanitizeWork(cur.blocks, input.work);
  if (!w.ok) return w;
  const { blocks: revised, changes } = applyEdits(cur.blocks, w.work.edits);
  const comments = w.work.annotations;
  if (input.decision === "changes_requested" && w.work.notes.trim().length < 5 && !changes.length && !comments.length) {
    return { ok: false, error: "To request a revision, edit the wording, add a comment, or write a note for your client." };
  }
  if (!revised.length) return { ok: false, error: "The document can't be empty." };

  const admin = supabaseAdmin();
  const { data: review, error } = await admin.from("document_lawyer_reviews").insert({
    link_id: r.link.id, document_id: r.link.document_id, lawyer_name: input.lawyerName.trim(), enrolment: input.enrolment?.trim() || null,
    lawyer_phone: r.link.lawyer_phone ?? null, decision: input.decision, comments: w.work.notes.trim() || null,
    edits: changes, annotations: comments, revised_blocks: changes.length ? revised : null,
  }).select("id").single();
  if (error || !review) return { ok: false, error: error?.code === "23505" ? "A decision has already been recorded for this request." : "Could not save your decision." };

  // The lawyer's wording becomes the client's document (new files; the original is kept).
  if (changes.length) {
    const rev = await saveRevision(r.link.document_id, revised, review.id);
    if (!rev.ok) {
      await admin.from("document_lawyer_reviews").delete().eq("id", review.id);
      return { ok: false, error: "We couldn't apply your changes to the document. Please try again." };
    }
    await admin.from("document_lawyer_reviews").update({ applied_revision: rev.revision }).eq("id", review.id);
  }
  await admin.from("document_review_links").update({ decided_at: new Date().toISOString(), work: w.work, work_saved_at: new Date().toISOString() }).eq("id", r.link.id);

  // Notify the user: in the app and by email.
  const [{ data: profile }, { data: owner }] = await Promise.all([
    admin.from("user_profiles").select("full_name").eq("id", r.link.user_id).single(),
    admin.auth.admin.getUserById(r.link.user_id),
  ]);
  const approved = input.decision === "approved";
  const title = cur.doc.title;
  const path = `/my-documents/${r.link.document_id}#lawyer-review`;
  const what = summary(changes.length, comments.length);
  const notesLine = [what ? `${what[0].toUpperCase()}${what.slice(1)}${changes.length ? " — already applied to your document" : ""}.` : "", w.work.notes.trim()].filter(Boolean).join("\n\n");
  await admin.from("user_notifications").insert({
    user_id: r.link.user_id, kind: "lawyer_review", link: path,
    title: (approved ? `${input.lawyerName} approved "${title}"` : `${input.lawyerName} asked for revisions to "${title}"`).slice(0, 200),
    body: notesLine.slice(0, 2000) || null,
  });
  const email = owner?.user?.email;
  if (email) {
    const mail = reviewDecisionEmail({ userName: profile?.full_name ?? "", lawyerName: input.lawyerName, documentTitle: title,
      decision: input.decision, comments: w.work.notes, changes: changes.length,
      annotations: comments.filter((a) => a.note).slice(0, 10).map((a) => ({ quote: a.quote, note: a.note! })),
      link: `${env().NEXT_PUBLIC_APP_URL}${path}` });
    const sent = await sendEmail({ to: email, ...mail });
    if (!sent.ok) logger.error("lawyer_review.notify_email_failed", { error: sent.error });
  }
  await admin.from("audit_logs").insert({ action: `lawyer_review.${input.decision}`, entity_type: "generated_document", entity_id: r.link.document_id,
    metadata: { link: r.link.id, changes: changes.length, comments: comments.length } });
  return { ok: true, applied: changes.length };
}

/** The user puts back the wording as generated (the lawyer's version stays in the review history). */
export async function restoreOriginalWording(userDb: SupabaseClient, userId: string, documentId: string) {
  const doc = await getOwnedDocument(userDb, userId, documentId);
  if (!doc || !doc.content_blocks) return false;
  const r = await saveRevision(documentId, null, null);
  if (r.ok) await supabaseAdmin().from("audit_logs").insert({ actor_id: userId, action: "document.restored_original", entity_type: "generated_document", entity_id: documentId });
  return r.ok;
}

/** Re-apply a lawyer's submitted wording (e.g. after restoring the original). */
export async function reapplyLawyerWording(userDb: SupabaseClient, userId: string, documentId: string, reviewId: string) {
  const doc = await getOwnedDocument(userDb, userId, documentId);
  if (!doc) return false;
  const { data: rv } = await supabaseAdmin().from("document_lawyer_reviews").select("id,revised_blocks")
    .eq("id", reviewId).eq("document_id", documentId).maybeSingle();
  if (!rv || !Array.isArray(rv.revised_blocks)) return false;
  return (await saveRevision(documentId, rv.revised_blocks as DocumentBlock[], reviewId)).ok;
}
