import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { loadDefinition, JURISDICTION_LABELS } from "@/lib/templates/load";
import { TemplateBuilder } from "@/components/admin/template-builder";
import { Alert } from "@/components/ui/primitives";
import { publishForUserReviewAction, saveVersionAction, transitionAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function VersionPage({ params, searchParams }: { params: Promise<{ versionId: string }>; searchParams: Promise<{ imported?: string; note?: string | string[]; ai?: string }> }) {
  const account = await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const [{ versionId }, sp] = await Promise.all([params, searchParams]);
  const notes = ([] as string[]).concat(sp.note ?? []);
  const db = await supabaseServer();
  const tpl = await loadDefinition(db, versionId);
  if (!tpl) notFound();
  const { data: reviews } = await db.from("legal_review_records")
    .select("reviewer_name,decision,notes,reviewed_at,languages_reviewed").eq("version_id", versionId).order("seq", { ascending: false });

  return (
    <div className="space-y-4">
      <Link href={`/admin/templates/${tpl.documentId}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-900"><ArrowLeft className="size-4" />All templates for {tpl.documentName.en}</Link>
      {sp.imported !== undefined && (
        <Alert tone="success">
          <p className="font-medium">{sp.ai ? "AI wrote" : "Your file was converted into"} a draft with {sp.imported} question{sp.imported === "1" ? "" : "s"}.</p>
          {sp.ai && <p className="mt-1 text-sm font-medium text-amber-900">AI can make legal mistakes: read every clause in English and Urdu, and the legal notes, before publishing.</p>}
          <p className="mt-1 text-sm">Next: check the questions and their labels (add Urdu labels if needed), look at the preview, then use <b>Publish</b> when you&apos;re happy.</p>
          {notes.length > 0 && <ul className="mt-2 list-disc ps-5 text-sm">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </Alert>
      )}
      <TemplateBuilder
        versionId={versionId}
        title={`${tpl.documentName.en} · ${tpl.variantName.en} · ${JURISDICTION_LABELS[tpl.jurisdiction].en} · v${tpl.versionNumber}`}
        status={tpl.status}
        initial={{
          sections: tpl.sections, fields: tpl.fields, clauses: tpl.clauses, languages: tpl.languages,
          formalities: tpl.formalities, isPlaceholder: tpl.isPlaceholder, legalBasis: tpl.legalBasis,
        }}
        meta={{ documentName: tpl.documentName, variantName: tpl.variantName, jurisdiction: tpl.jurisdiction, versionNumber: tpl.versionNumber }}
        canEdit={account.roles.some((r) => r === "super_admin" || r === "content_admin")}
        reviews={reviews ?? []}
        save={saveVersionAction}
        transition={transitionAction}
        publishForUserReview={account.roles.includes("super_admin") ? publishForUserReviewAction : undefined}
        reviewBasis={tpl.reviewBasis ?? "platform"}
      />
    </div>
  );
}
