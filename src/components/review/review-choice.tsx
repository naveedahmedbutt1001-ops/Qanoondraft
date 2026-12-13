"use client";
import { useActionState, useState } from "react";
import { CheckCircle2, Clock, Eye, FileDown, FileText, Loader2, Mail, Printer, Scale, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { ReviewRequestState } from "@/app/(portal)/my-documents/actions";

export type ReviewRequest = {
  id: string; lawyer_name: string; lawyer_email: string; lawyer_phone?: string | null; created_at: string; expires_at: string;
  email_sent_at: string | null; email_error: string | null; first_viewed_at: string | null; revoked_at: string | null; decided_at: string | null;
  review?: { decision: "approved" | "changes_requested"; comments: string | null; created_at: string; enrolment: string | null } | null;
};

/**
 * After generation the user chooses how to review the draft:
 *  - Review it myself: read the preview, then print / download.
 *  - Send for legal review: email a secure link (and the PDF) to their own lawyer.
 * Legal review is optional and never blocks printing.
 */
export function ReviewChoice({ documentId, requests, requestAction, revokeAction }: {
  documentId: string; requests: ReviewRequest[];
  requestAction: (s: ReviewRequestState, f: FormData) => Promise<ReviewRequestState>;
  revokeAction: (f: FormData) => Promise<void>;
}) {
  const [mode, setMode] = useState<"self" | "lawyer">(requests.length ? "lawyer" : "self");
  const [state, action, pending] = useActionState<ReviewRequestState, FormData>(requestAction, {});
  const latest = requests[0];

  return (
    <Card><CardBody className="space-y-4">
      <h2 className="font-semibold text-navy-900">Review your draft</h2>
      {latest?.review?.decision === "approved" && (
        <Alert tone="success"><CheckCircle2 className="me-1 inline size-4" />Approved by {latest.lawyer_name}{latest.review.enrolment ? ` (${latest.review.enrolment})` : ""}.</Alert>
      )}
      <div role="tablist" className="grid grid-cols-2 gap-2">
        {([["self", "Review it myself", Eye], ["lawyer", "Send for legal review", Scale]] as const).map(([m, label, Icon]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={cn("flex flex-col items-center gap-1 rounded-lg border p-3 text-center text-sm", mode === m ? "border-navy-900 bg-navy-50 font-medium" : "border-line hover:border-navy-700")}>
            <Icon className="size-5 text-gold-600" />{label}
          </button>
        ))}
      </div>

      {mode === "self" ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted">Read the draft carefully in the preview. When you&apos;re happy with it, print it or download it.</p>
          <div className="grid gap-2">
            <Button asChild><a href={`/api/documents/${documentId}/download?format=print`} target="_blank" rel="noopener"><Printer />Print</a></Button>
            <Button asChild variant="outline"><a href={`/api/documents/${documentId}/download?format=pdf`}><FileDown />Download PDF</a></Button>
            <Button asChild variant="outline"><a href={`/api/documents/${documentId}/download?format=docx`}><FileText />Download Word (editable)</a></Button>
          </div>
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
