"use client";
import { useActionState, useRef, useState, useTransition } from "react";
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
  enabled: boolean; paymentsOn: boolean; isSuperAdmin: boolean; orders: PaidReviewOrder[];
  /** Prices in paisa and options, from Admin → Paid reviews. */
  pricing: { reviewMinor: number; notary: { enabled: boolean; minor: number }; gazetted: { enabled: boolean; minor: number };
    delivery: { enabled: boolean; minor: number }; turnaroundText: string; deliveryText: string;
    /** Stamp paper: included value, and what this document needs (null = within the included value). */
    stampIncludedMinor: number; stampValueMinor: number | null };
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
  const paidActive = paid?.orders.some((o) => o.status !== "cancelled" && o.status !== "refunded");
  const [mode, setMode] = useState<"self" | "lawyer" | "ours">(showPaid && paidActive ? "ours" : requests.length ? "lawyer" : "self");
  const [state, action, pending] = useActionState<ReviewRequestState, FormData>(requestAction, {});
  const latest = requests[0];
  const tabs = ([["self", "Review it myself", Eye], ["lawyer", "Send to my lawyer", Scale], ["ours", "Our lawyer + attestation", BadgeCheck]] as const)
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
const pkr = (minor: number) => `PKR ${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(minor / 100)}`;
const ATTEST = { none: "No attestation", notary: "Notary public", gazetted: "Gazetted officer" } as const;

/** The steps of an order, as the customer sees them. */
function Steps({ o }: { o: PaidReviewOrder }) {
  const steps: [string, string | null, boolean][] = [
    ["Paid", o.paid_at, true],
    ["Reviewed by our lawyer", o.reviewed_at, true],
    [`Attested (${ATTEST[o.attestation]})`, o.attested_at, o.attestation !== "none"],
    [o.courier ? `Posted · ${o.courier} ${o.tracking_number ?? ""}` : "Posted to you", o.dispatched_at, o.posted],
    ["Delivered", o.delivered_at, o.posted],
  ];
  const shown = steps.filter((s) => s[2]);
  const next = shown.findIndex((s) => !s[1]);
  return (
    <ol className="space-y-1.5">
      {shown.map(([label, at], i) => (
        <li key={label} className={cn("flex items-start gap-2", !at && i !== next && "text-muted")}>
          {at ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" /> : i === next ? <Clock className="mt-0.5 size-4 shrink-0 text-gold-600" /> : <span className="mt-1.5 size-2.5 shrink-0 rounded-full border border-line" />}
          <span>{label}{at ? <span className="text-xs text-muted"> · {new Date(at).toLocaleDateString("en-PK", { day: "numeric", month: "short" })}</span> : null}</span>
        </li>
      ))}
    </ol>
  );
}

/** Review by QanoonDraft's own lawyers, with optional attestation and a posted hard copy. */
function PaidReview({ documentId, enabled, pricing, paymentsOn, isSuperAdmin, orders, startAction, cancelAction }: PaidReviewProps & { documentId: string }) {
  // Submitted by hand (not as a form action) so an error doesn't reset what the customer typed.
  const [state, setState] = useState<PaidReviewState>({});
  const [pending, startTransition] = useTransition();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (posted && !idsReady) { setState({ error: "Add every person named in the document and upload their ID (both sides of a CNIC or NICOP)." }); return; }
    const fd = new FormData(e.currentTarget);
    startTransition(async () => { setState(await startAction({}, fd)); });
  };
  const testFlag = useRef<HTMLInputElement>(null);
  const live = orders.find((o) => ["queued", "in_review", "reviewed", "attested", "dispatched"].includes(o.status));
  const unpaid = orders.find((o) => o.status === "awaiting_payment");
  const done = !live ? orders.find((o) => o.status === "delivered" || o.status === "completed") : undefined;
  const refunded = !live && !done ? orders.find((o) => o.status === "refunded") : undefined;
  const canOrder = enabled && !live;

  const firstAttest = pricing.notary.enabled ? "notary" : pricing.gazetted.enabled ? "gazetted" : "none";
  const [attestation, setAttestation] = useState<"none" | "notary" | "gazetted">(unpaid?.attestation ?? firstAttest);
  const [postWanted, setPost] = useState<boolean>(unpaid?.posted ?? pricing.delivery.enabled);
  const posted = attestation !== "none" || (pricing.delivery.enabled && postWanted);
  const stampExtra = posted ? Math.max(0, (pricing.stampValueMinor ?? 0) - pricing.stampIncludedMinor) : 0;
  const total = pricing.reviewMinor + (attestation === "none" ? 0 : pricing[attestation].minor) + (posted ? pricing.delivery.minor : 0) + stampExtra;
  const [people, setPeople] = useState<Person[]>([newPerson()]);
  const idsReady = people.every((p) => p.name.trim().length >= 2 && p.front && (p.type === "passport" || p.back));

  return (
    <div className="space-y-4 text-sm">
      {live && (
        <div className="rounded-lg border border-line bg-navy-50 p-3">
          <p className="mb-2 flex items-center gap-1.5 font-medium text-navy-900">
            {live.status === "in_review" ? <><PencilLine className="size-4" />Our lawyer is reviewing your document</> : <><BadgeCheck className="size-4 text-gold-600" />Your order</>}
          </p>
          <Steps o={live} />
          {(live.status === "queued" || live.status === "in_review") && <p className="mt-2 text-muted">Review due by <b className="text-ink">{dueLabel(live.due_at)}</b>.</p>}
          {live.status === "in_review" && <a href="#lawyer-review" className="mt-1 inline-block text-xs text-navy-800 underline">See the changes so far</a>}
        </div>
      )}
      {done && (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <p className="font-medium text-emerald-900">{done.status === "delivered" ? "Delivered" : "Reviewed by our lawyer"}</p>
          <Steps o={done} />
          <a href="#lawyer-review" className="text-xs text-navy-800 underline">See the lawyer&apos;s changes and comments</a>
        </div>
      )}
      {refunded && <Alert tone="info">Your earlier order was cancelled and refunded{refunded.status_reason ? `: ${refunded.status_reason}` : "."}</Alert>}

      {canOrder && (
        <form onSubmit={submit} className="space-y-4">
          <input type="hidden" name="id" value={documentId} />
          <input type="hidden" name="test" ref={testFlag} defaultValue="" />
          <div>
            <p className="font-medium text-navy-900">{done ? "Order again" : "Let us handle it"}</p>
            <p className="mt-1 text-muted">A qualified Pakistani lawyer checks your draft and corrects the wording within {pricing.turnaroundText}.{posted ? ` We then ${attestation === "none" ? "print it and post it" : "print it, have it attested and post it"} to you within ${pricing.deliveryText}.` : ""}</p>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="mb-1 font-medium text-ink">Lawyer review</legend>
            <p className="flex justify-between rounded-lg border border-line px-3 py-2"><span>Included</span><span>{pkr(pricing.reviewMinor)}</span></p>
          </fieldset>

          {(pricing.notary.enabled || pricing.gazetted.enabled) && (
            <fieldset className="space-y-1.5">
              <legend className="mb-1 font-medium text-ink">Attestation</legend>
              {(["notary", "gazetted", "none"] as const).filter((a) => a === "none" || pricing[a].enabled).map((a) => (
                <label key={a} className={cn("flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2", attestation === a ? "border-navy-900 bg-navy-50" : "border-line")}>
                  <span className="flex items-center gap-2"><input type="radio" name="attestation" value={a} checked={attestation === a} onChange={() => setAttestation(a)} className="accent-navy-900" />{ATTEST[a]}</span>
                  <span className="whitespace-nowrap text-muted">{a === "none" ? "—" : `+ ${pkr(pricing[a].minor)}`}</span>
                </label>
              ))}
            </fieldset>
          )}
          {!(pricing.notary.enabled || pricing.gazetted.enabled) && <input type="hidden" name="attestation" value="none" />}

          {pricing.delivery.enabled && (
            <fieldset className="space-y-2">
              <legend className="mb-1 font-medium text-ink">Hard copy by post (within Pakistan)</legend>
              <label className={cn("flex items-center justify-between rounded-lg border px-3 py-2", posted ? "border-navy-900 bg-navy-50" : "border-line", attestation !== "none" ? "cursor-default" : "cursor-pointer")}>
                <span className="flex items-center gap-2">
                  <input type="checkbox" name="posted" checked={posted} disabled={attestation !== "none"} onChange={(e) => setPost(e.target.checked)} className="accent-navy-900" />
                  Post it to me{attestation !== "none" ? " (needed for attestation)" : ""}
                </span>
                <span className="whitespace-nowrap text-muted">+ {pkr(pricing.delivery.minor)}</span>
              </label>
              {posted && (
                <div className="space-y-2 rounded-lg border border-line p-3">
                  <div><Label htmlFor="d-name">Recipient&apos;s name</Label><Input id="d-name" name="dName" required maxLength={120} /></div>
                  <div><Label htmlFor="d-phone">Phone (for the courier)</Label><Input id="d-phone" name="dPhone" type="tel" inputMode="tel" dir="ltr" required placeholder="0300 1234567" /></div>
                  <div><Label htmlFor="d-address">Address</Label>
                    <textarea id="d-address" name="dAddress" required rows={2} maxLength={400} className="w-full rounded-lg border border-line p-2 text-sm" placeholder="House, street, area" /></div>
                  <div className="grid grid-cols-[1fr_7rem] gap-2">
                    <div><Label htmlFor="d-city">City</Label><Input id="d-city" name="dCity" required maxLength={80} /></div>
                    <div><Label htmlFor="d-post">Postal code</Label><Input id="d-post" name="dPostcode" inputMode="numeric" maxLength={5} dir="ltr" placeholder="optional" /></div>
                  </div>
                </div>
              )}
            </fieldset>
          )}

          {posted && (
            <fieldset className="space-y-2">
              <legend className="mb-1 font-medium text-ink">Stamp paper</legend>
              <p className="flex justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <span>{pricing.stampValueMinor && pricing.stampValueMinor > pricing.stampIncludedMinor
                  ? <>This document needs {pkr(pricing.stampValueMinor)} stamp paper ({pkr(pricing.stampIncludedMinor)} included)</>
                  : <>Stamp paper up to {pkr(pricing.stampIncludedMinor)} included</>}</span>
                <span className="whitespace-nowrap text-muted">{stampExtra ? `+ ${pkr(stampExtra)}` : "Included"}</span>
              </p>
            </fieldset>
          )}

          {posted && <IdUploads people={people} setPeople={setPeople} />}
          <input type="hidden" name="people" value={JSON.stringify(people.filter((p) => p.front).map((p) => ({ name: p.name, type: p.type, front: p.front, back: p.type === "passport" ? undefined : p.back })))} />

          <div><Label htmlFor="pr-note">Anything for our lawyer to focus on? (optional)</Label>
            <textarea id="pr-note" name="note" rows={2} maxLength={1000} defaultValue={unpaid?.note ?? ""} className="w-full rounded-lg border border-line p-2 text-sm"
              placeholder="e.g. Please check the property description." /></div>

          <p className="flex items-baseline justify-between border-t border-line pt-3 font-medium text-navy-900"><span>Total</span><span className="text-lg">{pkr(total)}</span></p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {unpaid && paymentsOn && <p className="text-xs text-amber-800">Your earlier payment wasn&apos;t completed. You can try again.</p>}
          {paymentsOn ? (
            <Button type="submit" className="w-full" disabled={pending} onClick={() => { if (testFlag.current) testFlag.current.value = ""; }}>{pending ? <Loader2 className="animate-spin" /> : <CreditCard />}Pay {pkr(total)}</Button>
          ) : (
            <Button type="button" className="w-full" disabled>Coming soon: online payment</Button>
          )}
          {!paymentsOn && isSuperAdmin && (
            <Button type="submit" variant="outline" className="w-full" disabled={pending} onClick={() => { if (testFlag.current) testFlag.current.value = "1"; }}>Send as a test order (admin, no payment)</Button>
          )}
          <p className="text-xs text-muted">Paid securely through Safepay. Our lawyer reviews the wording of this document; it isn&apos;t advice on your wider matter.</p>
        </form>
      )}
      {unpaid && paymentsOn && (
        <form action={cancelAction}><input type="hidden" name="id" value={documentId} /><input type="hidden" name="order" value={unpaid.id} />
          <button className="text-xs text-muted hover:underline">Cancel unpaid request</button></form>
      )}
      {!enabled && !live && <p className="text-muted">This service isn&apos;t available right now.</p>}
    </div>
  );
}

/* ---------------- ID cards of everyone named in the document ---------------- */

type Person = { key: string; name: string; type: "cnic" | "nicop" | "passport"; front?: string; back?: string; busy?: "front" | "back"; error?: string };
const newPerson = (): Person => ({ key: Math.random().toString(36).slice(2), name: "", type: "cnic" });
const ID_LABEL = { cnic: "CNIC", nicop: "NICOP", passport: "Passport" } as const;

function IdUploads({ people, setPeople }: { people: Person[]; setPeople: (fn: (ps: Person[]) => Person[]) => void }) {
  const set = (key: string, patch: Partial<Person>) => setPeople((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const upload = async (key: string, side: "front" | "back", file?: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { set(key, { error: "That file is larger than 5 MB." }); return; }
    set(key, { busy: side, error: undefined });
    const fd = new FormData(); fd.append("file", file);
    try {
      const res = await fetch("/api/paid-review/upload", { method: "POST", body: fd });
      const j = (await res.json()) as { ref?: string; error?: string };
      set(key, j.ref ? { [side]: j.ref, busy: undefined } : { busy: undefined, error: j.error ?? "Upload failed." });
    } catch { set(key, { busy: undefined, error: "Upload failed. Check your connection." }); }
  };
  const sideBox = (p: Person, side: "front" | "back") => (
    <label key={side} className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-2 py-3 text-center text-xs",
      p[side] ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "border-line text-muted hover:border-navy-700")}>
      <input type="file" accept="image/jpeg,image/png,application/pdf" className="sr-only" onChange={(e) => upload(p.key, side, e.target.files?.[0])} />
      {p.busy === side ? <Loader2 className="size-4 animate-spin" /> : p[side] ? <CheckCircle2 className="size-4" /> : <FileDown className="size-4 rotate-180" />}
      {p.type === "passport" ? "Photo page" : side === "front" ? "Front" : "Back"}{p[side] ? " uploaded" : ""}
    </label>
  );
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium text-ink">ID cards of everyone named in the document</legend>
      <p className="text-xs text-muted">Needed for the stamp paper and attestation: CNIC (both sides), NICOP (both sides) or passport photo page. JPG, PNG or PDF, up to 5 MB each. Kept privately and deleted 30 days after your order is complete.</p>
      {people.map((p, i) => (
        <div key={p.key} className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex items-center justify-between"><span className="text-xs font-medium text-muted">Person {i + 1}</span>
            {people.length > 1 && <button type="button" onClick={() => setPeople((ps) => ps.filter((x) => x.key !== p.key))} className="text-xs text-red-700 hover:underline">Remove</button>}</div>
          <Input aria-label={`Person ${i + 1} name`} placeholder="Full name as on the ID" value={p.name} maxLength={120} onChange={(e) => set(p.key, { name: e.target.value })} />
          <select aria-label={`Person ${i + 1} ID type`} value={p.type} onChange={(e) => set(p.key, { type: e.target.value as Person["type"], back: undefined })}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
            {Object.entries(ID_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <div className={cn("grid gap-2", p.type === "passport" ? "grid-cols-1" : "grid-cols-2")}>
            {sideBox(p, "front")}{p.type !== "passport" && sideBox(p, "back")}
          </div>
          {p.error && <p className="text-xs text-red-700">{p.error}</p>}
        </div>
      ))}
      {people.length < 20 && <Button type="button" variant="outline" size="sm" onClick={() => setPeople((ps) => [...ps, newPerson()])}>Add another person</Button>}
    </fieldset>
  );
}
