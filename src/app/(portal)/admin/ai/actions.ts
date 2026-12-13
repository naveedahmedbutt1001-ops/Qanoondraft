"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { activeConnection, deleteConnection, logUse, makeDefault, saveConnection, testConnection } from "@/lib/ai/store";
import { generateTemplateDraft } from "@/lib/ai/templates";
import { createDraftVersion, describeTarget, readTarget } from "@/lib/templates/new-draft";

export type AiFormState = { ok?: string; error?: string };

const connSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  label: z.string().trim().min(1, "Give the connection a name.").max(60),
  kind: z.enum(["openai", "anthropic", "gemini", "openai_compatible"]),
  base_url: z.string().trim().max(200).optional().default(""),
  model: z.string().trim().min(1, "Enter the model name.").max(100).regex(/^[A-Za-z0-9._:/@-]+$/, "The model name has unexpected characters."),
  api_key: z.string().trim().max(500).optional().default(""),
  is_active: z.string().optional().transform((v) => v === "on"),
});

export async function saveConnectionAction(_: AiFormState, form: FormData): Promise<AiFormState> {
  const account = await requireAdmin(["super_admin"]);
  const p = connSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  if (p.data.kind === "openai_compatible" && !/^https:\/\/[^\s]+$/.test(p.data.base_url)) return { error: "Enter the service's base URL, starting with https:// (e.g. https://openrouter.ai/api/v1)." };
  if (p.data.api_key && p.data.api_key.length < 16) return { error: "That API key looks too short." };
  const r = await saveConnection(account.user.id, { id: p.data.id || undefined, label: p.data.label, kind: p.data.kind, baseUrl: p.data.base_url,
    model: p.data.model, apiKey: p.data.api_key || undefined, isActive: p.data.is_active });
  if (!r.ok) return { error: r.error };
  revalidatePath("/admin/ai");
  return { ok: "Saved. Use “Test” to check it works." };
}

export async function testConnectionAction(id: string): Promise<{ ok: boolean; message: string }> {
  const account = await requireAdmin(["super_admin"]);
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: "Unknown connection." };
  const r = await testConnection(account.user.id, id);
  revalidatePath("/admin/ai");
  return r;
}

export async function defaultConnectionAction(form: FormData) {
  const account = await requireAdmin(["super_admin"]);
  const id = String(form.get("id"));
  if (z.string().uuid().safeParse(id).success) await makeDefault(account.user.id, id);
  revalidatePath("/admin/ai");
}

export async function deleteConnectionAction(form: FormData) {
  const account = await requireAdmin(["super_admin"]);
  const id = String(form.get("id"));
  if (z.string().uuid().safeParse(id).success) await deleteConnection(account.user.id, id);
  revalidatePath("/admin/ai");
}

/** Per category: may subscribers draft documents with AI here? */
export async function setCategoryAiAction(categoryId: string, on: boolean): Promise<{ ok: boolean }> {
  const account = await requireAdmin(["super_admin"]);
  if (!z.string().uuid().safeParse(categoryId).success) return { ok: false };
  const db = await supabaseServer();
  const { error } = await db.from("document_categories").update({ ai_user_drafting: on }).eq("id", categoryId);
  if (error) return { ok: false };
  await db.from("audit_logs").insert({ actor_id: account.user.id, action: on ? "ai.user_drafting_on" : "ai.user_drafting_off", entity_type: "document_category", entity_id: categoryId }).then(() => null, () => null);
  revalidatePath("/admin/ai");
  return { ok: true };
}

/** Admin: describe a document → AI drafts a full bilingual template into a new draft version. */
export async function generateTemplateAction(_: AiFormState, form: FormData): Promise<AiFormState> {
  const account = await requireAdmin(["super_admin", "content_admin"]);
  const t = readTarget(form);
  if (!t.ok) return { error: t.error };
  const instructions = String(form.get("instructions") ?? "").trim();
  if (instructions.length < 20) return { error: "Describe the document in a bit more detail (at least a sentence or two)." };
  if (instructions.length > 6000) return { error: "Please keep the description under 6,000 characters." };

  const c = await activeConnection();
  if (!c) return { error: "No AI connection yet. Add one in Admin → AI connections first." };
  const db = await supabaseServer();
  const about = await describeTarget(db, t.target);

  let result;
  try {
    result = await generateTemplateDraft(c.conn, { documentName: about.name, categoryName: about.category, jurisdiction: t.target.jurisdiction, instructions });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "The AI request failed.";
    await logUse({ userId: account.user.id, kind: "admin_template", providerId: c.id, ok: false, error: msg });
    return { error: `${c.label}: ${msg}` };
  }
  await logUse({ userId: account.user.id, kind: "admin_template", providerId: c.id, ok: true, inChars: result.chars.in, outChars: result.chars.out });
  if (!result.draft.clauses.length) return { error: "The AI did not produce any clauses. Try describing the document differently." };

  const r = await createDraftVersion(db, t.target, { ...result.draft },
    `AI draft (${c.label} · ${c.conn.model}) requested by ${account.profile?.full_name ?? "admin"}`);
  if (!r.ok) return { error: r.error };
  const q = new URLSearchParams({ imported: String(result.draft.fields.length), ai: "1" });
  [...new Set([...result.problems, ...r.problems])].slice(0, 6).forEach((n) => q.append("note", n.slice(0, 300)));
  redirect(`/admin/templates/version/${r.versionId}?${q}`);
}
