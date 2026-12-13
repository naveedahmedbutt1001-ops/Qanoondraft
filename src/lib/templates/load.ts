import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Jurisdiction, Lang, TemplateDefinition } from "@/lib/engine";

export type LoadedTemplate = TemplateDefinition & {
  status: "draft" | "under_review" | "approved" | "published" | "archived";
  templateId: string;
  documentId: string;
  documentSlug: string;
  legalBasis: string | null;
};

/** Load one version as an engine definition. RLS decides visibility. */
export async function loadDefinition(db: SupabaseClient, versionId: string): Promise<LoadedTemplate | null> {
  if (!/^[0-9a-f-]{36}$/i.test(versionId)) return null;
  const { data, error } = await db.rpc("get_template_definition_v2", { p_version: versionId });
  if (error || !data) return null;
  const d = data as LoadedTemplate;
  return { ...d, formalities: d.formalities ?? {}, sections: d.sections ?? [], fields: d.fields ?? [], clauses: d.clauses ?? [] };
}

export type PublishedOption = {
  version_id: string; variant_slug: string; variant_en: string; variant_ur: string;
  variant_description: string | null; jurisdiction: Jurisdiction; languages: Lang[];
};

export async function publishedOptions(db: SupabaseClient, slug: string): Promise<PublishedOption[]> {
  const { data } = await db.rpc("published_options", { p_document_slug: slug });
  return (data ?? []) as PublishedOption[];
}

export const JURISDICTION_LABELS: Record<Jurisdiction, { en: string; ur: string }> = {
  federal: { en: "All Pakistan (general)", ur: "پورا پاکستان (عمومی)" },
  punjab: { en: "Punjab", ur: "پنجاب" },
  sindh: { en: "Sindh", ur: "سندھ" },
  kpk: { en: "Khyber Pakhtunkhwa", ur: "خیبر پختونخوا" },
  balochistan: { en: "Balochistan", ur: "بلوچستان" },
  ict: { en: "Islamabad Capital Territory", ur: "اسلام آباد وفاقی دارالحکومت" },
  ajk: { en: "Azad Jammu and Kashmir", ur: "آزاد جموں و کشمیر" },
  gb: { en: "Gilgit-Baltistan", ur: "گلگت بلتستان" },
};
