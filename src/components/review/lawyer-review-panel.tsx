import { CheckCircle2, Clock, History, MessageSquare, PencilLine, RotateCcw } from "lucide-react";
import type { DocumentBlock } from "@/lib/engine";
import { diffWords, locate, type Annotation, type AppliedEdit, type ReviewWork } from "@/lib/review/edits";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PanelReview = {
  id: string; decision: "approved" | "changes_requested"; comments: string | null; created_at: string; enrolment: string | null;
  edits: AppliedEdit[]; annotations: Annotation[]; applied_revision: number | null;
};
export type PanelLink = { id: string; lawyer_name: string; first_viewed_at: string | null; work: ReviewWork | null; work_saved_at: string | null;
  decided_at: string | null; revoked_at: string | null; expires_at: string; review: PanelReview | null };

/**
 * On the user's document page: what their lawyer said and changed.
 * Decided reviews show the applied wording changes (word by word), comments and notes.
 * A review in progress shows the lawyer's changes so far (live, from their autosave).
 */
export function LawyerReviewPanel({ link, blocks, revisedByThis, hasRevision, documentId, restoreAction, reapplyAction, ur }: {
  link: PanelLink; blocks: DocumentBlock[]; revisedByThis: boolean; hasRevision: boolean; documentId: string; ur: boolean;
  restoreAction: (f: FormData) => Promise<void>; reapplyAction: (f: FormData) => Promise<void>;
}) {
  const r = link.review;
  const inProgress = !r && !link.revoked_at && new Date(link.expires_at) > new Date() && !!link.first_viewed_at;
  if (!r && !inProgress) return null;

  const changes: AppliedEdit[] = r ? r.edits
    : Object.entries(link.work?.edits ?? {}).map(([k, after]) => ({ i: Number(k), before: blocks[Number(k)]?.text ?? "", after }))
      .filter((c) => c.before.trim() !== c.after.trim());
  const anns = (r ? r.annotations : link.work?.annotations ?? []);
  const comments = anns.filter((a) => a.kind === "comment" && a.note);
  const highlights = anns.filter((a) => a.kind === "highlight");
  const notes = r ? r.comments : link.work?.notes;
  const label = (i: number) => (blocks[i]?.number !== undefined ? `Clause ${blocks[i].number}` : `Paragraph ${i + 1}`);

  return (
    <Card id="lawyer-review" className={cn("scroll-mt-6 border-2", r?.decision === "approved" ? "border-emerald-300" : r ? "border-amber-300" : "border-navy-100")}>
      <CardBody className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-semibold text-navy-900">
              {r?.decision === "approved" ? <CheckCircle2 className="size-5 text-emerald-600" /> : <Clock className="size-5 text-amber-600" />}
              {r ? (r.decision === "approved" ? `Approved by ${link.lawyer_name}` : `${link.lawyer_name} asked for a revision`) : `${link.lawyer_name} is reviewing your draft`}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {r ? `${new Date(r.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })}${r.enrolment ? ` · ${r.enrolment}` : ""}`
                : `Changes so far — last saved ${link.work_saved_at ? new Date(link.work_saved_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", timeStyle: "short", dateStyle: "medium" }) : "—"}. They are applied when your lawyer sends a decision.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="neutral"><PencilLine className="size-3" />{changes.length} change{changes.length === 1 ? "" : "s"}</Badge>
            <Badge tone="neutral"><MessageSquare className="size-3" />{comments.length} comment{comments.length === 1 ? "" : "s"}</Badge>
          </div>
        </div>

        {r && changes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            <span>{revisedByThis ? "Your lawyer's wording has been applied to your document and to the PDF/Word downloads." : "You restored the original wording. Your lawyer's version is kept here."}</span>
            {revisedByThis ? (
              <form action={restoreAction}><input type="hidden" name="id" value={documentId} />
                <Button size="sm" variant="outline"><History />Restore original wording</Button></form>
            ) : !hasRevision && (
              <form action={reapplyAction}><input type="hidden" name="id" value={documentId} /><input type="hidden" name="review" value={r.id} />
                <Button size="sm" variant="outline"><RotateCcw />Use lawyer&apos;s wording again</Button></form>
            )}
          </div>
        )}

        {notes?.trim() && (
          <div>
            <h3 className="mb-1 text-sm font-semibold text-navy-900">Notes</h3>
            <p dir="auto" className="whitespace-pre-wrap rounded-lg bg-navy-50 p-3 text-sm">{notes}</p>
          </div>
        )}

        {comments.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-navy-900">Comments on the text</h3>
            <ol className="space-y-2">
              {comments.map((a, n) => (
                <li key={a.id} className="rounded-lg border border-line p-3 text-sm">
                  <p className="text-xs text-muted">{n + 1}. {label(a.i)}</p>
                  <p dir="auto" className={cn("mt-1", ur && "font-urdu leading-loose")}><mark className="rounded-sm bg-amber-200 px-0.5">“{a.quote}”</mark></p>
                  <p dir="auto" className="mt-1.5">{a.note}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
        {highlights.length > 0 && (
          <p className="text-xs text-muted">Highlighted: {highlights.map((h) => `“${h.quote.slice(0, 40)}${h.quote.length > 40 ? "…" : ""}”`).join(", ")}</p>
        )}

        {changes.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-navy-900">Wording changes</h3>
            <ul className="space-y-2">
              {changes.map((c) => (
                <li key={c.i} className="rounded-lg border border-line p-3 text-sm">
                  <p className="mb-1 text-xs text-muted">{c.label ?? label(c.i)}{!c.after.trim() && " — removed"}</p>
                  <p dir="auto" className={cn("whitespace-pre-wrap", ur && "font-urdu leading-loose")}>
                    {diffWords(c.before, c.after).map((p, k) => p.type === "same" ? <span key={k}>{p.text}</span>
                      : p.type === "del" ? <del key={k} className="bg-red-100 text-red-800 decoration-red-500">{p.text}</del>
                      : <ins key={k} className="bg-emerald-100 text-emerald-900 no-underline">{p.text}</ins>)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!r && !changes.length && !comments.length && <p className="text-sm text-muted">Your lawyer has opened the draft. Their changes will appear here as they work.</p>}
      </CardBody>
    </Card>
  );
}

export { locate };
