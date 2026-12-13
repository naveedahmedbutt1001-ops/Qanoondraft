import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/server";
import { renderDocx } from "@/lib/engine/render/docx";
import { renderPdf } from "@/lib/engine/render/pdf";
import { activeConnection, logUse } from "@/lib/ai/store";
import { generateDocumentDraft } from "@/lib/ai/templates";
import { aiModel, sealFormData } from "./service";
import { pdfEngine, renderFonts } from "./render-config";
import { logger } from "@/lib/logger";

/** Categories where this user may draft with AI right now, plus their monthly allowance. */
export async function aiDraftingStatus(userDb: SupabaseClient, access: { all: boolean; categories: string[]; aiLimit: number }) {
  const [{ data: cats }, { data: used }] = await Promise.all([
    userDb.from("document_categories").select("id,name_en,name_ur").eq("is_active", true).eq("ai_user_drafting", true).order("sort_order"),
    userDb.rpc("my_ai_usage"),
  ]);
  const enabled = cats ?? [];
  const mine = enabled.filter((c) => access.all || access.categories.includes(c.id));
  return { enabled, mine, used: (used as number | null) ?? 0, limit: access.aiLimit };
}

export type AiDraftResult = { ok: true; documentId: string } | { ok: false; error: string };

export async function createAiDocument(userDb: SupabaseClient, user: { id: string }, access: { all: boolean; categories: string[]; aiLimit: number },
  input: { categoryId: string; title: string; description: string; language: "en" | "ur" }): Promise<AiDraftResult> {
  const status = await aiDraftingStatus(userDb, access);
  const cat = status.mine.find((c) => c.id === input.categoryId);
  if (!cat) return { ok: false, error: status.enabled.some((c) => c.id === input.categoryId) ? "Your plan doesn't include this category." : "AI drafting isn't available for this category." };
  if (status.limit <= 0) return { ok: false, error: "Your plan doesn't include AI drafts." };
  if (status.used >= status.limit) return { ok: false, error: `You've used all ${status.limit} AI drafts included this month. The allowance resets on the 1st.` };

  const c = await activeConnection().catch(() => null);
  if (!c) return { ok: false, error: "AI drafting isn't available right now. Please try again later." };

  let draft;
  try {
    draft = await generateDocumentDraft(c.conn, { categoryName: cat.name_en, language: input.language, jurisdiction: "federal", title: input.title, description: input.description });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "The AI request failed.";
    await logUse({ userId: user.id, kind: "user_document", providerId: c.id, categoryId: cat.id, ok: false, error: msg });
    logger.warn("ai.user_draft_failed", { error: msg });
    return { ok: false, error: msg.startsWith("The AI declined") ? msg : "The AI couldn't draft this document. Please add more detail or try again in a minute. (Failed attempts don't count towards your allowance.)" };
  }

  const admin = supabaseAdmin();
  const title = (input.title.trim() || draft.title).slice(0, 200);
  // The row is inserted with the service role; the database still checks the user's plan covers the category.
  const { data: row, error } = await admin.from("generated_documents").insert({
    user_id: user.id, source: "ai", category_id: cat.id, language: input.language, title, ai_blocks: draft.blocks,
    form_data_ciphertext: sealFormData(user.id, { request_title: input.title, request: input.description }),
  }).select("id,created_at").single();
  if (error || !row) {
    if (error?.message.includes("NO_ACTIVE_SUBSCRIPTION")) return { ok: false, error: "Your plan doesn't include this category." };
    return { ok: false, error: "We couldn't save the draft. Please try again." };
  }

  // Word always; PDF when the PDF service is available (otherwise "Download PDF" opens the print view).
  try {
    const model = aiModel({ language: input.language, created_at: row.created_at, ai_blocks: draft.blocks, title });
    const fonts = await renderFonts();
    const [docx, pdf] = await Promise.all([
      renderDocx(model, fonts.docx),
      pdfEngine().then((eng) => renderPdf(model, eng, fonts.html)).catch(() => null),
    ]);
    const base = `${user.id}/${row.id}`;
    const bucket = env().DOCUMENTS_BUCKET;
    const up = await admin.storage.from(bucket).upload(`${base}/document.docx`, docx, { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    if (up.error) throw new Error(up.error.message);
    if (pdf) await admin.storage.from(bucket).upload(`${base}/document.pdf`, pdf, { contentType: "application/pdf" });
    await admin.from("generated_documents").update({ storage_path_docx: `${base}/document.docx`, storage_path_pdf: pdf ? `${base}/document.pdf` : null }).eq("id", row.id);
  } catch (e) {
    logger.error("ai.user_draft_files_failed", { error: String(e) });   // the document still opens and prints from the page
  }
  await logUse({ userId: user.id, kind: "user_document", providerId: c.id, categoryId: cat.id, documentId: row.id, ok: true, inChars: draft.chars.in, outChars: draft.chars.out });
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "document.ai_drafted", entity_type: "generated_document", entity_id: row.id, metadata: { category: cat.id, provider: c.id } });
  return { ok: true, documentId: row.id };
}
