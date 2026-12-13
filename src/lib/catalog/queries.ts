import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LibraryDoc } from "@/components/library/document-grid";

/** Library listing with optional category filter and full-text search (RLS applies). */
export async function listLibrary(db: SupabaseClient, opts: { category?: string; q?: string }) {
  const { data: categories } = await db.from("document_categories")
    .select("id,slug,name_en,name_ur,icon").eq("is_active", true).order("sort_order");

  let query = db.from("legal_documents")
    .select("slug,name_en,name_ur,description_en,icon,publication_status,category_id,document_variants(count)")
    .neq("publication_status", "unpublished")
    .order("sort_order");
  const cat = categories?.find((c) => c.slug === opts.category);
  if (cat) query = query.eq("category_id", cat.id);
  const q = opts.q?.trim().slice(0, 80);
  if (q) query = query.ilike("name_en", `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);

  const { data } = await query;
  const bySlug = new Map((categories ?? []).map((c) => [c.id, c.slug]));
  const docs: LibraryDoc[] = (data ?? []).map((d) => ({
    slug: d.slug, name_en: d.name_en, name_ur: d.name_ur, description_en: d.description_en, icon: d.icon,
    publication_status: d.publication_status,
    variants: (d.document_variants as unknown as { count: number }[])?.[0]?.count ?? 1,
    category_slug: bySlug.get(d.category_id) ?? "", category_id: d.category_id,
  }));
  // Published first, then the rest in catalogue order.
  docs.sort((a, b) => Number(b.publication_status === "published") - Number(a.publication_status === "published"));
  return { categories: categories ?? [], docs, activeCategory: cat?.slug };
}
