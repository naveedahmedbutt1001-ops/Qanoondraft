import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { loadDefinition, JURISDICTION_LABELS } from "@/lib/templates/load";
import { assemble, formalityWarnings, lintTemplate, validateForm } from "@/lib/engine";
import { sampleData } from "@/lib/engine/sample-data";
import { renderHtml } from "@/lib/engine/render/html";
import { renderFonts } from "@/lib/documents/render-config";
import { Alert, Badge, Card, CardBody } from "@/components/ui/primitives";
import { ReviewForm } from "@/components/admin/review-form";
import { recordReviewAction } from "../../templates/actions";

export const dynamic = "force-dynamic";

/** Reviewer's workspace: the full EN and UR texts side by side, the form schema, and the decision form. */
export default async function ReviewVersion({ params }: { params: Promise<{ versionId: string }> }) {
  const account = await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const { versionId } = await params;
  const tpl = await loadDefinition(await supabaseServer(), versionId);
  if (!tpl) notFound();
  const fonts = (await renderFonts()).html;
  const data = validateForm(tpl, sampleData(tpl)).clean;
  const previews = tpl.languages.map((l) => {
    try { return { l, html: renderHtml(assemble(tpl, data, l), fonts) }; }
    catch (e) { return { l, html: null, error: String(e) }; }
  });
  const problems = lintTemplate(tpl);
  const isReviewer = account.roles.includes("legal_reviewer");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl text-navy-900">{tpl.documentName.en} · {tpl.variantName.en}</h1>
        <p className="text-sm text-muted">{JURISDICTION_LABELS[tpl.jurisdiction].en} · version {tpl.versionNumber} · <Badge>{tpl.status.replace("_", " ")}</Badge></p>
      </header>
      {tpl.isPlaceholder && <Alert tone="error">This version is marked as a placeholder and cannot be approved.</Alert>}
      {problems.length > 0 && <Alert tone="warning">Structural problems: {problems.join("; ")}</Alert>}

      <div className="grid gap-4 xl:grid-cols-2">
        {previews.map((p) => (
          <Card key={p.l} className="overflow-hidden">
            <div className="border-b border-line px-4 py-2 text-sm font-medium">{p.l === "en" ? "English text" : "Urdu text"} <span className="text-xs text-muted">(rendered with sample answers)</span></div>
            {p.html ? <iframe title={`${p.l} preview`} sandbox="" srcDoc={p.html} className="h-[70vh] w-full bg-white" /> : <CardBody className="text-sm text-red-700">{p.error}</CardBody>}
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card><CardBody>
            <h2 className="mb-2 font-semibold text-navy-900">Legal basis recorded</h2>
            <p className="whitespace-pre-wrap text-sm">{tpl.legalBasis || <span className="text-muted">None entered.</span>}</p>
            <h2 className="mb-2 mt-5 font-semibold text-navy-900">Warnings shown to users</h2>
            <ul className="list-disc space-y-1 ps-5 text-sm">{formalityWarnings(tpl, "en").map((w) => <li key={w}>{w}</li>)}</ul>
          </CardBody></Card>
          <Card><CardBody>
            <h2 className="mb-3 font-semibold text-navy-900">Clauses and conditions</h2>
            <ol className="space-y-2 text-sm">{tpl.clauses.map((c) => (
              <li key={c.key}><code className="text-xs">{c.key}</code> <Badge>{c.kind}</Badge>
                {c.includeWhen && <span className="ms-2 text-xs text-muted">only when <code>{JSON.stringify(c.includeWhen)}</code></span>}
                {c.repeatOver && <span className="ms-2 text-xs text-muted">repeated for each {c.repeatOver}</span>}</li>
            ))}</ol>
          </CardBody></Card>
          <Card className="overflow-x-auto"><CardBody>
            <h2 className="mb-3 font-semibold text-navy-900">Form fields</h2>
            <table className="w-full text-xs">
              <thead className="text-left text-muted"><tr><th className="py-1">Key</th><th>Label (EN / UR)</th><th>Type</th><th>Rules</th></tr></thead>
              <tbody className="divide-y divide-line">{tpl.fields.map((f) => (
                <tr key={f.key}><td className="py-1 font-mono">{f.key}</td><td>{f.label.en} / <span lang="ur">{f.label.ur}</span></td><td>{f.type}</td>
                  <td>{[f.required && "required", f.showWhen && "conditional", f.validation && Object.keys(f.validation).join(",")].filter(Boolean).join(" · ")}</td></tr>
              ))}</tbody>
            </table>
          </CardBody></Card>
        </div>
        {isReviewer && tpl.status === "under_review"
          ? <ReviewForm versionId={versionId} languages={tpl.languages} disabled={tpl.isPlaceholder} record={recordReviewAction} />
          : <Alert tone="info">{tpl.status === "under_review" ? "Only a legal reviewer can record a decision." : "This version is not awaiting review."}</Alert>}
      </div>
    </div>
  );
}
