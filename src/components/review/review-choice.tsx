"use client";
import { useActionState, useRef, useState } from "react";
import { BadgeCheck, CheckCircle2, Clock, CreditCard, Eye, FileDown, FileText, Loader2, Mail, PencilLine, Printer, Scale, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { PaidReviewState, ReviewRequestState } from "@/app/(portal)/my-documents/actions";
import type { PaidReviewOrder } from "@/lib/paid-review";

export type ReviewRequest = {
  id: string; lawyer_name: string; lawyer_email: string; lawyer_phone?: string | null; created_at: string; expires_at: string;
  email_sent_at: string | null; email_error: string | null; first_viewed_at: string | null; revoked_at: string | null; decided_at: string | null;
  paid_review?: boolean;
  review?: { decision: "approved" | "changes_requested"; comments: string | null; created_at: string; enrolment: string | null } | null;
};

/**
 * After generation the user chooses how to review the draft:
 *  - Review it myself: read the preview, then print / download.
 *  - Send for legal review: email a secure link (and the PDF) to their own lawyer.
 * Legal review is optional and never blocks printing.
 */
export type PaidReviewProps = {
  enabled: boolean; price: string; turnaround: string; paymentsOn: boolean; isSuperAdmin: boolean; orders: PaidReviewOrder[];
  startAction: (s: PaidReviewState, f: FormData) => Promise<PaidReviewState>;
  cancelAction: (f: FormData) => Promise<void>;
};

export function ReviewChoice({ documentId, requests: all, requestAction, revokeAction, paid }: {
  documentId: string; requests: ReviewRequest[];
  requestAction: (s: ReviewRequestState, f: FormData) => Promise<ReviewRequestState>;
  revokeAction: (f: FormData) => Promise<void>;
  paid?: PaidReviewProps;
}) {
  // Reviews by our own lawyers have their own tab; the "my lawyer" list shows the customer's lawyers only.
  const requests = all.filter((r) => !r.paid_review);
  const showPaid = !!paid && (paid.enabled || paid.orders.length > 0);
  const paidActive = paid?.orders.some((o) => ["awaiting_payment", "queued", "in_review", "completed"].includes(o.status));
  const [mode, setMode] = useState<"self" | "lawyer" | "ours">(showPaid && paidActive ? "ours" : requests.length ? "lawyer" : "self");
  const [state, action, pending] = useActionState<ReviewRequestState, FormData>(requestAction, {});
  const latest = requests[0];
  const tabs = ([["self", "Review it myself", Eye], ["lawyer", "Send to my lawyer", Scale], ["ours", `Our lawyer · ${paid?.price ?? ""}`, BadgeCheck]] as const)
    .filter(([m]) => m !== "ours" || showPaid);

  return (
    <Card><CardBody className="space-y-4">
      <h2 className="font-semibold text-navy-900">Review your draft</h2>
      {latest?.review?.decision === "approved" && (
        <Alert tone="success"><CheckCircle2 className="me-1 inline size-4" />Approved by {latest.lawyer_name}{latest.review.enrolment ? ` (${latest.review.enrolment})` : ""}.</Alert>
      )}
      <div role="tablist" className={cn("grid gap-2", tabs.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {tabs.map(([m, label, Icon]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={cn("flex flex-col items-center gap-1 rounded-lg border p-3 text-center", tabs.length === 3 ? "px-1.5 text-xs" : "text-sm",
              mode === m ? "border-navy-900 bg-navy-50 font-medium" : "border-line hover:border-navy-700")}>
            <Icon className="size-5 text-gold-600" />{label}
          </button>
        ))}
      </div>

      {mode === "ours" && paid ? <PaidReview documentId={documentId} {...paid} /> : mode === "self" ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted">Read the draft carefully in the preview. When you&apos;re happy with it, print it or download it.</p>
          <div className="grid gap-2">
            <Button asChild><a href={`/api/documents/${documentId}/download?format=print`} target="_blank" rel="noopener"><Printer />Print</a></Button>
            <Button asChild variant="outline"><a href={`/api/documents/${documentId}/download?format=pdf`}><FileDown />Download PDF</a></Button>
            <Button asChild variant="outline"><a href={`/api/documents/${documentId}/download?format=docx`}><FileText />Download Word (editable)</a></Button>
          </div>
          <p className="text-xs text-muted">Laid out for stamp paper (Legal size): page 1 starts below the stamp. You can switch to A4 or plain paper in the print view.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <form action={action} className="space-y-3">
            <p className="text-sm text-muted">We&apos;ll email your lawyer the draft and a secure link. They don&apos;t need an account. They can edit the wording, highlight and comment, then approve it or ask for a revision. Their wording changes are applied to your document and you&apos;ll be notified.</p>
            <input type="hidden" name="id" value={documentId} />
            <div><Label htmlFor="lawyerName">Lawyer&apos;s name</Label><Input id="lawyerName" name="lawyerName" required placeholder="e.g. Adv. Sara Malik" /></div>
            <div><Label htmlFor="lawyerEmail">Lawyer&apos;s email</Label><Input id="lawyerEmail" name="lawyerEmail" type="email" required dir="ltr" /></div>
            <div><Label htmlFor="lawyerPhone">Lawyer&apos;s phone (optional)</Label><Input id="lawyerPhone" name="lawyerPhone" type="tel" inputMode="tel" dir="ltr" placeholder="0300 1234567" /></div>
            <div><Label htmlFor="message">Message (optional)</Label>
              <textarea id="message" name="message" rows={3} maxLength={1000} className="w-full rounded-lg border border-line p-3 text-sm" placeholder="e.g. Please check the property description and the witness details." /></div>
            {state.error && <Alert tone="error">{state.error}</Alert>}
            {state.ok && <Alert tone="success">{state.ok}</Alert>}
            <Button type="submit" className="w-full" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Mail />}Send for review</Button>
            <p className="text-xs text-muted">The link expires after 14 days. The email includes your draft, so check the address carefully.</p>
          </form>

          {requests.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Review requests</h3>
              <ul className="space-y-3">{requests.map((r) => <RequestItem key={r.id} r={r} documentId={documentId} revokeAction={revokeAction} />)}</ul>
            </div>
          )}
        </div>
      )}
    </CardBody></Card>
  );
}

function RequestItem({ r, documentId, revokeAction }: { r: ReviewRequest; documentId: string; revokeAction: (f: FormData) => Promise<void> }) {
  const expired = !r.decided_at && new Date(r.expires_at) < new Date();
  const status = r.review ? (r.review.decision === "approved" ? ["Approved", "success"] : ["Revision requested", "warning"])
    : r.revoked_at ? ["Withdrawn", "neutral"] : expired ? ["Expired", "neutral"] : r.email_error ? ["Email failed", "danger"]
    : r.first_viewed_at ? ["Lawyer is reviewing", "gold"] : ["Sent", "neutral"];
  return (
    <li className="rounded-lg border border-line p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div><p className="font-medium">{r.lawyer_name}</p><p className="text-xs text-muted" dir="ltr">{r.lawyer_email}{r.lawyer_phone ? ` · ${r.lawyer_phone}` : ""}</p></div>
        <Badge tone={status[1] as "success"}>{r.review?.decision === "approved" ? <CheckCircle2 className="size-3" /> : r.review ? <Clock className="size-3" /> : r.email_error ? <XCircle className="size-3" /> : null}{status[0]}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted">Sent {new Date(r.created_at).toLocaleDateString("en-PK", { dateStyle: "medium" })}</p>
      {r.review && <a href="#lawyer-review" className="mt-2 inline-block text-xs text-navy-800 underline">See the lawyer&apos;s changes and comments</a>}
      {!r.review && !r.revoked_at && !expired && (
        <form action={revokeAction} className="mt-2">
          <input type="hidden" name="link" value={r.id} /><input type="hidden" name="id" value={documentId} />
          <button className="text-xs text-red-700 hover:underline">Withdraw request</button>
        </form>
      )}
    </li>
  );
}

const dueLabel = (iso: string | null) => iso
  ? new Intl.DateTimeFormat("en-PK", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).format(new Date(iso))
  : "";

/** Review by QanoonDraft's own lawyers: a fixed price per document. */
function PaidReview({ documentId, enabled, price, turnaround, paymentsOn, isSuperAdmin, orders, startAction, cancelAction }: PaidReviewProps & { documentId: string }) {
  const [state, run, pending] = useActionState<PaidReviewState, FormData>(startAction, {});
  const testFlag = useRef<HTMLInputElement>(null);
  const open = orders.find((o) => o.status === "queued" || o.status === "in_review");
  const unpaid = orders.find((o) => o.status === "awaiting_payment");
  const done = orders.find((o) => o.status === "completed");
  const refunded = !open && !done ? orders.find((o) => o.status === "refunded") : undefined;
  const canOrder = enabled && !open;

  return (
    <div className="space-y-4 text-sm">
      {open && (
        <div className={cn("rounded-lg border p-3", open.status === "in_review" ? "border-gold-500 bg-gold-100" : "border-emerald-200 bg-emerald-50")}>
          <p className="flex items-center gap-1.5 font-medium text-navy-900">
            {open.status === "in_review" ? <><PencilLine className="size-4" />Our lawyer is reviewing your document</> : <><CheckCircle2 className="size-4 text-emerald-700" />Paid: your document is in the queue</>}
          </p>
          <p className="mt-1 text-muted">You&apos;ll get a reply by <b className="text-ink">{dueLabel(open.due_at)}</b>. We&apos;ll notify you here and by email.</p>
          {open.status === "in_review" && <a href="#lawyer-review" className="mt-1 inline-block text-xs text-navy-800 underline">See the changes so far</a>}
        </div>
      )}
      {done && !open && (
        <Alert tone="success"><BadgeCheck className="me-1 inline size-4" />Reviewed by our lawyer{done.completed_at ? ` on ${new Date(done.completed_at).toLocaleDateString("en-PK", { dateStyle: "medium" })}` : ""}. <a href="#lawyer-review" className="underline">See their changes and comments</a>.</Alert>
      )}
      {refunded && <Alert tone="info">Your earlier paid review was cancelled and refunded{refunded.status_reason ? `: ${refunded.status_reason}` : "."}</Alert>}

      {canOrder && (
        <form action={run} className="space-y-3">
          <input type="hidden" name="id" value={documentId} />
          <input type="hidden" name="test" ref={testFlag} defaultValue="" />
          <div>
            <p className="font-medium text-navy-900">{done ? "Want another review?" : "Have one of our lawyers check this document"}</p>
            <ul className="mt-2 space-y-1.5 text-muted">
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-600" />A qualified Pakistani lawyer reads your draft</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-600" />They correct the wording directly and add comments</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-600" />Approved, or a revised version, within <b className="text-ink">{turnaround}</b></li>
            </ul>
          </div>
          <div><Label htmlFor="pr-note">Anything to focus on? (optional)</Label>
            <textarea id="pr-note" name="note" rows={3} maxLength={1000} defaultValue={unpaid?.note ?? ""} className="w-full rounded-lg border border-line p-3 text-sm"
              placeholder="e.g. Please check the property description and that the powers are wide enough." /></div>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {unpaid && paymentsOn && <p className="text-xs text-amber-800">Your earlier payment wasn&apos;t completed. You can try again.</p>}
          {paymentsOn ? (
            <Button type="submit" className="w-full" disabled={pending} onClick={() => { if (testFlag.current) testFlag.current.value = ""; }}>{pending ? <Loader2 className="animate-spin" /> : <CreditCard />}Pay {price} and send for review</Button>
          ) : (
            <Button type="button" className="w-full" disabled>Coming soon: online payment</Button>
          )}
          {!paymentsOn && isSuperAdmin && (
            <Button type="submit" variant="outline" className="w-full" disabled={pending} onClick={() => { if (testFlag.current) testFlag.current.value = "1"; }}>Send as a test order (admin, no payment)</Button>
          )}
          <p className="text-xs text-muted">{price} per document, paid securely through Safepay. Our lawyer reviews the wording of this draft; it isn&apos;t advice on your wider matter.</p>
        </form>
      )}
      {unpaid && paymentsOn && (
        <form action={cancelAction}><input type="hidden" name="id" value={documentId} /><input type="hidden" name="order" value={unpaid.id} />
          <button className="text-xs text-muted hover:underline">Cancel unpaid request</button></form>
      )}
      {!enabled && !open && <p className="text-muted">Reviews by our lawyers aren&apos;t available right now.</p>}
    </div>
  );
}
