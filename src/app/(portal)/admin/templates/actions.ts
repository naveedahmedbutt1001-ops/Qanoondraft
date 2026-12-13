"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { lintTemplate, type TemplateDefinition } from "@/lib/engine";

const J = z.enum(["federal", "punjab", "sindh", "kpk", "balochistan", "ict", "ajk", "gb"]);
const clean = (m: string) => m.replace(/^.*?:\s*/, "");

export async function createTemplateAction(form: FormData) {
  await requireAdmin(["super_admin", "content_admin"]);
  const p = z.object({ variant: z.string().uuid(), jurisdiction: J, document: z.string().uuid() }).parse(Object.fromEntries(form));
  const db = await supabaseServer();
  const { data: templateId, error } = await db.rpc("admin_ensure_template", { p_variant: p.variant, p_jurisdiction: p.jurisdiction });
  if (error) redirect(`/admin/templates/${p.document}?error=${encodeURIComponent(clean(error.message))}`);
  const { data: versionId, error: e2 } = await db.rpc("admin_create_version", { p_template: templateId, p_clone_from: null });
  if (e2) redirect(`/admin/templates/${p.document}?error=${encodeURIComponent(clean(e2.message))}`);
  redirect(`/admin/templates/version/${versionId}`);
}

export async function newVersionAction(form: FormData) {
  await requireAdmin(["super_admin", "content_admin"]);
  const p = z.object({ template: z.string().uuid(), from: z.string().uuid() }).parse(Object.fromEntries(form));
  const { data, error } = await (await supabaseServer()).rpc("admin_create_version", { p_template: p.template, p_clone_from: p.from });
  if (error) throw new Error(clean(error.message));
  redirect(`/admin/templates/version/${data}`);
}

export type BuilderDraft = Pick<TemplateDefinition, "sections" | "fields" | "clauses" | "languages" | "formalities" | "isPlaceholder"> & {
  legalBasis: string | null; changeNotes?: string | null;
};

export async function saveVersionAction(versionId: string, def: BuilderDraft): Promise<{ ok?: true; error?: string }> {
  await requireAdmin(["super_admin", "content_admin"]);
  if (JSON.stringify(def).length > 500_000) return { error: "Template is too large." };
  const { error } = await (await supabaseServer()).rpc("admin_save_version", { p_version: versionId, p_def: def });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/admin/templates/version/${versionId}`);
  return { ok: true };
}

export async function transitionAction(versionId: string, to: "under_review" | "draft" | "published" | "archived"): Promise<{ ok?: true; error?: string }> {
  await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const db = await supabaseServer();
  if (to === "under_review") {
    // Only well-formed templates can be sent to the legal reviewer.
    const { data } = await db.rpc("get_template_definition", { p_version: versionId });
    const problems = data ? lintTemplate(data as TemplateDefinition) : ["Template not found"];
    if (problems.length) return { error: `Fix these first: ${problems.slice(0, 3).join("; ")}` };
  }
  const { error } = await db.rpc("admin_transition_version", { p_version: versionId, p_to: to });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/admin/templates/version/${versionId}`);
  revalidatePath("/admin/review");
  return { ok: true };
}

export async function recordReviewAction(versionId: string, decision: "approved" | "changes_requested" | "rejected", languages: ("en" | "ur")[], notes: string) {
  await requireAdmin(["legal_reviewer"]);
  if (decision !== "approved" && notes.trim().length < 5) return { error: "Explain what needs to change." };
  const { error } = await (await supabaseServer()).rpc("admin_record_review", {
    p_version: versionId, p_decision: decision, p_languages: languages, p_notes: notes.slice(0, 5000),
  });
  if (error) return { error: clean(error.message) };
  revalidatePath("/admin/review");
  return { ok: true as const };
}

/** Super admin: publish as a drafting aid; users are told to have their own lawyer review the output. */
export async function publishForUserReviewAction(versionId: string): Promise<{ ok?: true; error?: string }> {
  await requireAdmin(["super_admin"]);
  const db = await supabaseServer();
  const { data } = await db.rpc("get_template_definition", { p_version: versionId });
  const problems = data ? lintTemplate(data as TemplateDefinition) : ["Template not found"];
  if (problems.length) return { error: `Fix these first: ${problems.slice(0, 3).join("; ")}` };
  const { error } = await db.rpc("admin_publish_for_user_review", { p_version: versionId });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/admin/templates/version/${versionId}`);
  return { ok: true };
}
