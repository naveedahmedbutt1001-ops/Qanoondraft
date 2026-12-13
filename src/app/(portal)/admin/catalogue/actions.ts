"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";

export type CatState = { ok?: string; error?: string };
const ROLES = ["super_admin", "content_admin"] as const;
const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,80}$/, "Web address: use lowercase letters, numbers and hyphens");
/** Fill an empty slug from the English name, so admins never have to think about it. */
const withSlug = (form: FormData) => {
  const o = Object.fromEntries(form) as Record<string, string>;
  if (!o.slug?.trim()) o.slug = slugify(o.name_en ?? "");
  return o;
};
const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const friendly = (msg: string) =>
  msg.includes("duplicate key") ? "That name/web address is already used — change the web address." : msg.includes("row-level security") ? "You don't have permission." : msg;

async function audit(action: string, id: string, meta: object = {}) {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  // audit_logs is not writable by API roles; record through the service role.
  const { supabaseAdmin } = await import("@/lib/supabase/server");
  await supabaseAdmin().from("audit_logs").insert({ actor_id: user?.id, action, entity_type: "catalogue", entity_id: id, metadata: meta });
}

const categorySchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  slug, name_en: text(120), name_ur: text(120), description_en: optional(400), description_ur: optional(400),
  icon: z.string().trim().max(40).default("file-text"), sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.string().optional().transform((v) => v === "on"),
});

export async function saveCategoryAction(_: CatState, form: FormData): Promise<CatState> {
  await requireAdmin([...ROLES]);
  const p = categorySchema.safeParse(withSlug(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { id, ...row } = p.data;
  const db = await supabaseServer();
  const { data, error } = id
    ? await db.from("document_categories").update(row).eq("id", id).select("id").single()
    : await db.from("document_categories").insert(row).select("id").single();
  if (error) return { error: friendly(error.message) };
  await audit(id ? "category.updated" : "category.created", data.id, { slug: row.slug });
  revalidatePath("/admin/catalogue");
  return { ok: "Category saved." };
}

const documentSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  category_id: z.string().uuid("Choose a category"), slug, name_en: text(160), name_ur: text(160),
  description_en: optional(600), description_ur: optional(600), icon: z.string().trim().max(40).default("file-text"),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  unpublished: z.string().optional().transform((v) => v === "on"),
  stamp_paper: z.string().trim().optional().transform((v) => (v ? Math.round(Number(v) * 100) : null))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 100000000), "Stamp paper value must be a number of rupees."),
});

export async function saveDocumentAction(_: CatState, form: FormData): Promise<CatState> {
  await requireAdmin([...ROLES]);
  const p = documentSchema.safeParse(withSlug(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { id, unpublished, stamp_paper, ...fields } = p.data;
  const row = { ...fields, stamp_paper_minor: stamp_paper };
  const db = await supabaseServer();
  if (id) {
    const { error } = await db.from("legal_documents").update({
      ...row, ...(unpublished ? { publication_status: "unpublished" } : {}),
    }).eq("id", id);
    if (error) return { error: friendly(error.message) };
    // Lifting an "unpublished" override: recompute status from template state.
    if (!unpublished) {
      const { data: cur } = await db.from("legal_documents").select("publication_status").eq("id", id).single();
      if (cur?.publication_status === "unpublished") {
        await db.from("legal_documents").update({ publication_status: "coming_soon" }).eq("id", id);
        const { supabaseAdmin } = await import("@/lib/supabase/server");
        await supabaseAdmin().rpc("refresh_document_publication", { p_doc: id });
      }
    }
    await audit("document.updated", id, { slug: row.slug, unpublished });
    revalidatePath(`/admin/catalogue/documents/${id}`);
    return { ok: "Document saved." };
  }
  const { data, error } = await db.from("legal_documents").insert({ ...row, publication_status: "coming_soon" }).select("id").single();
  if (error) return { error: friendly(error.message) };
  await db.from("document_variants").insert({ legal_document_id: data.id, slug: "standard", name_en: "Standard", name_ur: "معیاری" });
  await audit("document.created", data.id, { slug: row.slug });
  redirect(`/admin/catalogue/documents/${data.id}`);
}

const variantSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")), legal_document_id: z.string().uuid(), slug,
  name_en: text(120), name_ur: text(120), description_en: optional(400), description_ur: optional(400),
  sort_order: z.coerce.number().int().min(0).max(999).default(0), is_active: z.string().optional().transform((v) => v === "on"),
});

export async function saveVariantAction(_: CatState, form: FormData): Promise<CatState> {
  await requireAdmin([...ROLES]);
  const p = variantSchema.safeParse(withSlug(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { id, ...row } = p.data;
  const db = await supabaseServer();
  const { error } = id ? await db.from("document_variants").update(row).eq("id", id) : await db.from("document_variants").insert(row);
  if (error) return { error: friendly(error.message) };
  await audit(id ? "variant.updated" : "variant.created", row.legal_document_id, { variant: row.slug });
  revalidatePath(`/admin/catalogue/documents/${row.legal_document_id}`);
  return { ok: "Variation saved." };
}
