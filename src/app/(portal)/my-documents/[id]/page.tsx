import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Copy, Languages, Trash2 } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { documentModel, getOwnedDocument } from "@/lib/documents/service";
import { renderFonts } from "@/lib/documents/render-config";
import { renderHtml } from "@/lib/engine/render/html";
import { LawyerReviewPanel, type PanelLink } from "@/components/review/lawyer-review-panel";
import { loadDefinition } from "@/lib/templates/load";
import { formalityWarnings } from "@/lib/engine";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody } from "@/components/ui/primitives";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { formatDate } from "@/lib/utils";
import { cancelPaidReviewAction, deleteDocumentAction, duplicateDocumentAction, otherLanguageAction, reapplyLawyerAction, requestReviewAction, restoreOriginalAction, revokeReviewAction, startPaidReviewAction } from "../actions";
import { confirmOnReturn, getPaidReviewSettings, orderPayments, ordersForDocument } from "@/lib/paid-review";
import { ReviewChoice, type ReviewRequest } from "@/components/review/review-choice";

export const metadata = { title: "Document" };

const ERRORS: Record<string, string> = {
  not_published: "This template has been updated since this document was created. Use Duplicate to create a new draft on the current version.",
  not_entitled: "You need an active subscription to generate documents.",
  failed: "We couldn't generate the document. Please try again.",
};

export default async function DocumentPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; error?: string; paid_review?: string; paid_review_cancelled?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const account = await getAccount();
  const db = await supabaseServer();
  const doc = await getOwnedDocument(db, account.user.id, id);
  if (!doc) notFound();
  // Back from Safepay: confirm the payment with Safepay before the page loads the order.
  const paidReturn = sp.paid_review ? await confirmOnReturn(account.user.id, sp.paid_review) : null;
  const [m, tpl, { data: links }, fonts, paidSettings, orders] = await Promise.all([
    documentModel(db, account.user.id, doc),
    doc.template_version_id ? loadDefinition(db, doc.template_version_id) : Promise.resolve(null),
    db.from("document_review_links")
      .select("id,lawyer_name,lawyer_email,lawyer_phone,paid_review,created_at,expires_at,email_sent_at,email_error,first_viewed_at,revoked_at,decided_at,work,work_saved_at,document_lawyer_reviews(id,decision,comments,created_at,enrolment,edits,annotations,applied_revision)")
      .eq("document_id", id).eq("user_id", account.user.id).order("created_at", { ascending: false }),
    renderFonts(),
    getPaidReviewSettings(db),
    ordersForDocument(db, id),
  ]);
  const html = m ? renderHtml(m.model, { ...fonts.html }) : null;
  const requests: ReviewRequest[] = (links ?? []).map((l) => {
    const r = (l as { document_lawyer_reviews: unknown }).document_lawyer_reviews;
    return { ...(l as unknown as ReviewRequest), review: (Array.isArray(r) ? r[0] : r) ?? null };
  });
  // Most recent review that has something to show (a decision, or a lawyer working on it now).
  const panelLink = requests.find((r) => r.review || (!r.revoked_at && r.first_viewed_at && new Date(r.expires_at) > new Date())) as unknown as PanelLink | undefined;
  const revisedBy = (doc as { revised_by_review?: string | null }).revised_by_review ?? null;
  const other = doc.language === "en" ? "Urdu" : "English";
  const canOther = account.canGenerate && tpl?.status === "published" && tpl.languages.length > 1;
  const isAi = doc.source === "ai";
  const docMeta = { name_en: isAi ? `AI draft · ${(doc.document_categories as unknown as { name_en: string } | null)?.name_en ?? ""}` : (doc.legal_documents as unknown as { name_en: string } | null)?.name_en ?? "" };

  return (
    <div className="space-y-6">
      <Link href="/my-documents" className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-900"><ArrowLeft className="size-4" />My documents</Link>

      {sp.created && <Alert tone="success">Your document is ready{Number(sp.created) > 1 ? ` — ${sp.created} language versions were created; find the other in My Documents` : ""}. Review it carefully before signing.</Alert>}
      {sp.error && <Alert tone="error">{ERRORS[sp.error] ?? "Something went wrong."}</Alert>}
      {paidReturn === "paid" && <Alert tone="success">Payment received. Our lawyer will review your document within {paidSettings.turnaroundText}. We&apos;ll keep you updated at each step.</Alert>}
      {paidReturn === "pending" && <Alert tone="info">We&apos;re waiting for Safepay to confirm your payment. This usually takes a minute; refresh this page shortly. If you were charged, your review is safe.</Alert>}
      {sp.paid_review_cancelled && <Alert tone="info">Payment cancelled. Your document hasn&apos;t been sent for review.</Alert>}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-navy-900">{doc.title}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            {docMeta.name_en} · {formatDate(doc.created_at)} <Badge>{doc.language === "ur" ? "اردو" : "English"}</Badge>
            {tpl && <span>· template v{tpl.versionNumber}</span>}
          </p>
        </div>

      </header>

      {isAi && (
        <Alert tone="warning"><AlertTriangle className="me-1 inline size-4" /><b>AI-generated draft.</b> It was written by an AI tool from your description and has not been checked by a lawyer. It may leave out things the law requires or include mistakes. Read it carefully and send it to your own lawyer for review (below) before you sign, stamp or file it.</Alert>
      )}
      {tpl?.reviewBasis === "user_lawyer" && (
        <Alert tone="warning"><AlertTriangle className="me-1 inline size-4" />This draft was produced from a template that has not been reviewed by a lawyer on our behalf. We strongly recommend having it checked by your own lawyer before you sign, stamp or file it. You can send it for review below.</Alert>
      )}

      {panelLink && m && (
        <LawyerReviewPanel link={panelLink} blocks={m.model.blocks} documentId={doc.id} ur={doc.language === "ur"}
          revisedByThis={!!panelLink.review && revisedBy === panelLink.review.id} hasRevision={!!doc.content_blocks}
          restoreAction={restoreOriginalAction} reapplyAction={reapplyLawyerAction} />
      )}
      {doc.content_blocks && <p className="text-xs text-muted">The preview and downloads below show the wording as revised by your lawyer.</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="overflow-hidden">
          {html ? <iframe title="Document preview" sandbox="" srcDoc={html} className="h-[80vh] w-full bg-white" />
            : <CardBody className="text-sm text-muted">Preview unavailable.</CardBody>}
        </Card>
        <aside className="space-y-4">
          <ReviewChoice documentId={doc.id} requests={requests} requestAction={requestReviewAction} revokeAction={revokeReviewAction}
            paid={{ enabled: paidSettings.enabled, pricing: { reviewMinor: paidSettings.reviewMinor, notary: paidSettings.notary, gazetted: paidSettings.gazetted,
                delivery: paidSettings.delivery, turnaroundText: paidSettings.turnaroundText, deliveryText: paidSettings.deliveryText,
                stampIncludedMinor: paidSettings.stampIncludedMinor,
                stampValueMinor: (doc.legal_documents as unknown as { stamp_paper_minor?: number | null } | null)?.stamp_paper_minor ?? null },
              paymentsOn: !!orderPayments(), isSuperAdmin: account.roles.includes("super_admin"), orders,
              startAction: startPaidReviewAction, cancelAction: cancelPaidReviewAction }} />
          {tpl && formalityWarnings(tpl, "en").length > 0 && (
            <Alert tone="warning"><p className="mb-1 font-semibold">Before you sign</p>
              <ul className="list-disc space-y-1 ps-4">{formalityWarnings(tpl, "en").map((w) => <li key={w}>{w}</li>)}</ul></Alert>
          )}
          <Card><CardBody className="space-y-3">
            {canOther && (
              <form action={otherLanguageAction}><input type="hidden" name="id" value={doc.id} />
                <Button variant="outline" className="w-full"><Languages />Create {other} version</Button></form>
            )}
            {account.canGenerate && !isAi && (
              <form action={duplicateDocumentAction}><input type="hidden" name="id" value={doc.id} />
                <Button variant="outline" className="w-full"><Copy />Duplicate as new draft</Button></form>
            )}
            <form action={deleteDocumentAction}><input type="hidden" name="id" value={doc.id} />
              <ConfirmSubmit message="Delete this document permanently? This cannot be undone." className="w-full text-red-700"><Trash2 />Delete</ConfirmSubmit>
            </form>
          </CardBody></Card>
        </aside>
      </div>
    </div>
  );
}
