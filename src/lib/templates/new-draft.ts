import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lintTemplate, type TemplateDefinition } from "@/lib/engine";

/**
 * Shared by "Upload a template" and "Generate with AI": pick (or create) the
 * document, then save a template definition into a NEW DRAFT version, which
 * the admin checks in the builder before publishing. Runs as the signed-in
 * admin (RLS + role-checked RPCs apply).
 */
const J = z.enum(["federal", "punjab", "sindh", "kpk", "balochistan", "ict", "ajk", "gb"]);
export const targetSchema = z.object({
  mode: z.enum(["existing", "new"]),
  document_id: z.string().optional().default(""),
  name_en: z.string().trim().max(160).optional().default(""),
  name_ur: z.string().trim().max(160).optional().default(""),
  category_id: z.string().optional().default(""),
  jurisdiction: J.default("federal"),
});
export type Target = z.infer<typeof targetSchema>;

const clean = (m: string) => m.replace(/^.*?:\s*/, "");
const slugify = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "document";

export function readTarget(form: FormData): { ok: true; target: Target } | { ok: false; error: string } {
  const p = targetSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!p.success) return { ok: false, error: "Please complete the form." };
  const t = p.data;
  if (t.mode === "new") {
    if (!t.name_en || !t.name_ur) return { ok: false, error: "Give the new document an English and an Urdu name." };
    if (!z.string().uuid().safeParse(t.category_id).success) return { ok: false, error: "Choose a category for the new document." };
  } else if (!z.string().uuid().safeParse(t.document_id).success) {
    return { ok: false, error: "Choose which document this template is for." };
  }
  return { ok: true, target: t };
}

/** Name and category of the target document, e.g. for an AI prompt. */
export async function describeTarget(db: SupabaseClient, t: Target): Promise<{ name: string; category: string }> {
  if (t.mode === "new") {
    const { data: c } = await db.from("document_categories").select("name_en").eq("id", t.category_id).maybeSingle();
    return { name: t.name_en, category: c?.name_en ?? "" };
  }
  const { data: d } = await db.from("legal_documents").select("name_en,document_categories(name_en)").eq("id", t.document_id).maybeSingle();
  return { name: d?.name_en ?? "Document", category: (d?.document_categories as unknown as { name_en: string } | null)?.name_en ?? "" };
}

type Draft = Pick<TemplateDefinition, "sections" | "fields" | "clauses" | "languages" | "formalities"> & { legalBasis: string | null };

export async function createDraftVersion(db: SupabaseClient, t: Target, def: Draft, changeNotes: string):
  Promise<{ ok: true; versionId: string; problems: string[] } | { ok: false; error: string }> {
  let documentId = t.document_id;
  if (t.mode === "new") {
    let created: { id: string } | null = null;
    for (let i = 0; i < 4 && !created; i++) {
      const slug = i ? `${slugify(t.name_en)}-${i + 1}` : slugify(t.name_en);
      const { data, error } = await db.from("legal_documents")
        .insert({ category_id: t.category_id, slug, name_en: t.name_en, name_ur: t.name_ur, publication_status: "coming_soon" }).select("id").single();
      if (data) created = data;
      else if (!error?.message.includes("duplicate")) return { ok: false, error: clean(error?.message ?? "Could not create the document.") };
    }
    if (!created) return { ok: false, error: "A document with this name already exists. Pick it under “A document already in the library” instead." };
    documentId = created.id;
    await db.from("document_variants").insert({ legal_document_id: documentId, slug: "standard", name_en: "Standard", name_ur: "معیاری" });
  }
  const { data: variant } = await db.from("document_variants").select("id").eq("legal_document_id", documentId)
    .eq("is_active", true).order("sort_order").limit(1).maybeSingle();
  if (!variant) return { ok: false, error: "That document has no active variation. Add one on the document page first." };

  const { data: templateId, error: e1 } = await db.rpc("admin_ensure_template", { p_variant: variant.id, p_jurisdiction: t.jurisdiction });
  if (e1) return { ok: false, error: clean(e1.message) };
  const { data: versionId, error: e2 } = await db.rpc("admin_create_version", { p_template: templateId, p_clone_from: null });
  if (e2) return { ok: false, error: clean(e2.message) };
  const payload = { ...def, isPlaceholder: false, changeNotes: changeNotes.slice(0, 500) };
  const { error: e3 } = await db.rpc("admin_save_version", { p_version: versionId, p_def: payload });
  if (e3) return { ok: false, error: `The template could not be saved: ${clean(e3.message)}` };
  const problems = lintTemplate({ ...payload, versionId, versionNumber: 0, documentName: { en: "", ur: "" }, variantName: { en: "", ur: "" }, jurisdiction: t.jurisdiction } as TemplateDefinition);
  return { ok: true, versionId: versionId as string, problems };
}
