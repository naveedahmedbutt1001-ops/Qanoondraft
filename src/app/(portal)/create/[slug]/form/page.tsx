import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { loadDefinition } from "@/lib/templates/load";
import { loadDraft } from "@/lib/documents/service";
import { FormWizard } from "@/components/forms/form-wizard";
import { DISCLAIMER } from "@/lib/legal-copy";
import { generateAction, saveDraftAction } from "../../actions";
import type { FormData } from "@/lib/engine";

export const metadata = { title: "Create document" };

export default async function FormPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string; draft?: string }>;
}) {
  const [{ slug }, { v, draft }] = await Promise.all([params, searchParams]);
  const account = await getAccount();
  if (!account.canGenerate) redirect("/subscription");
  const db = await supabaseServer();

  let initial: FormData = {};
  let step = 0;
  let draftId: string | null = null;
  let versionId = v ?? "";
  if (draft) {
    const d = await loadDraft(db, account.user.id, draft);
    if (!d) notFound();
    initial = d.data; step = d.current_step; draftId = d.id; versionId = d.template_version_id;
  }

  const tpl = await loadDefinition(db, versionId);
  if (!tpl || tpl.documentSlug !== slug) notFound();
  const { data: docRow } = await db.from("legal_documents").select("category_id").eq("id", tpl.documentId).maybeSingle();
  if (!account.canUseCategory(docRow?.category_id)) redirect(`/subscription?need=${docRow?.category_id ?? ""}`);
  if (tpl.status !== "published") {
    // A draft started on a version that has since been replaced: carry the answers to the current version.
    const { data: t } = await db.from("document_templates").select("published_version_id").eq("id", tpl.templateId).maybeSingle();
    if (t?.published_version_id && draftId) redirect(`/create/${slug}/form?v=${t.published_version_id}&draft=${draftId}&migrated=1`);
    notFound();
  }

  return (
    <FormWizard
      definition={tpl}
      initialData={initial}
      initialStep={step}
      draftId={draftId}
      needsDisclaimer={!account.profile?.disclaimer_accepted_at}
      disclaimer={DISCLAIMER}
      uiLang={account.profile?.preferred_language === "ur" ? "ur" : "en"}
      saveDraft={saveDraftAction}
      generate={generateAction}
    />
  );
}
