import Link from "next/link";
import { AlertTriangle, BadgeCheck, Clock, MapPin, PencilLine, Stamp, Undo2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { getPaidReviewSettings, orderPayments } from "@/lib/paid-review";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input } from "@/components/ui/primitives";
import { PaidReviewSettingsForm } from "@/components/admin/paid-review-settings";
import { cn, formatPkr } from "@/lib/utils";
import { advancePaidReviewAction, openPaidReviewAction, refundPaidReviewAction, savePaidReviewSettingsAction } from "./actions";

export const metadata = { title: "Admin · Paid reviews" };
export const dynamic = "force-dynamic";

type Order = {
  id: string; status: string; price_minor: number; provider: string; note: string | null;
  paid_at: string | null; due_at: string | null; completed_at: string | null; created_at: string; status_reason: string | null;
  document: { id: string; title: string; language: string };
  customer: { id: string; name: string | null; email: string | null };
  assigned: { id: string; name: string | null } | null;
  decision: "approved" | "changes_requested" | null;
  attestation: "none" | "notary" | "gazetted"; posted: boolean;
  delivery: { name: string | null; phone: string | null; address: string | null; city: string | null; postcode: string | null };
  courier: string | null; tracking_number: string | null;
  stamp_paper_minor: number;
  ids: { id: string; name: string; type: "cnic" | "nicop" | "passport"; back: boolean }[];
};
const ID_LABEL = { cnic: "CNIC", nicop: "NICOP", passport: "Passport" } as const;
const ATTEST = { none: "No attestation", notary: "Notary public", gazetted: "Gazetted officer" } as const;
const STATUS: Record<string, [string, "warning" | "gold" | "success" | "neutral"]> = {
  queued: ["Waiting for review", "warning"], in_review: ["In review", "gold"], reviewed: ["Reviewed: attest next", "warning"],
  attested: ["Attested: post next", "warning"], dispatched: ["Posted", "gold"], delivered: ["Delivered", "success"],
  completed: ["Done (review only)", "success"], refunded: ["Refunded", "neutral"],
};

const when = (iso: string) => new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).format(new Date(iso));

/** "in 5 h" / "3 h overdue" */
function dueText(iso: string | null) {
  if (!iso) return { text: "—", late: false, soon: false };
  const h = Math.round((Date.parse(iso) - Date.now()) / 3_600_000);
  if (h < 0) return { text: `${-h} h overdue`, late: true, soon: false };
  return { text: h < 1 ? "due within the hour" : `due in ${h} h`, late: false, soon: h < 6 };
}

export default async function PaidReviewsPage({ searchParams }: { searchParams: Promise<{ scope?: string; error?: string; ok?: string }> }) {
  const account = await requireAdmin(["super_admin", "legal_reviewer", "support"]);
  const sp = await searchParams;
  const scope = sp.scope === "done" ? "done" : "open";
  const isSuper = account.roles.includes("super_admin");
  const canReview = isSuper || account.roles.includes("legal_reviewer");
  const db = await supabaseServer();
  const [{ data }, settings] = await Promise.all([db.rpc("admin_list_paid_reviews", { p_scope: scope }), getPaidReviewSettings(db)]);
  const orders = (data ?? []) as Order[];
  const paymentsOn = !!orderPayments();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl text-navy-900">Paid reviews</h1>
        <p className="mt-1 text-sm text-muted">Customers pay for one of your lawyers to review a document within {settings.turnaroundText}, and can add attestation (notary public or gazetted officer) and a posted hard copy. Start an order to open it in the review editor: edit the wording, highlight and comment, then approve or request a revision; the customer is notified and your wording is applied to their document. Then record attestation, posting (with tracking) and delivery here; the customer is told at each step.</p>
      </header>

      {sp.error && <Alert tone="error">{sp.error}</Alert>}
      {sp.ok === "refunded" && <Alert tone="success">Marked as refunded and the customer was told. Refund the payment itself in the Safepay dashboard.</Alert>}
      {!paymentsOn && (
        <Alert tone="warning"><AlertTriangle className="me-1 inline size-4" />Online payment isn&apos;t on yet, so customers see this option as “coming soon”. To take payments, set <code>PAYMENT_PROVIDER=safepay</code> and the Safepay keys, including <code>SAFEPAY_PUBLIC_KEY</code>, in your hosting settings. Meanwhile a super admin can try the whole flow with a free test order from any of their own documents.</Alert>
      )}

      <div className="flex gap-2 text-sm">
        {(["open", "done"] as const).map((s) => (
          <Link key={s} href={`/admin/paid-reviews?scope=${s}`}
            className={cn("rounded-full border px-3 py-1", scope === s ? "border-navy-900 bg-navy-900 text-white" : "border-line hover:border-navy-700")}>
            {s === "open" ? "To do" : "Finished"}
          </Link>
        ))}
      </div>

      {orders.length === 0 ? (
        <Card><CardBody className="text-sm text-muted">{scope === "open" ? "No paid reviews waiting. New orders appear here as soon as the payment is confirmed." : "No finished reviews yet."}</CardBody></Card>
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => {
            const due = dueText(o.due_at);
            const mine = o.assigned?.id === account.user.id;
            return (
              <li key={o.id}><Card className={cn(o.status !== "completed" && due.late && "border-red-300")}><CardBody className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-navy-900">{o.document.title} <Badge>{o.document.language === "ur" ? "اردو" : "English"}</Badge></p>
                    <p className="text-sm text-muted">{o.customer.name ?? "Customer"} · <span dir="ltr">{o.customer.email}</span></p>
                    <p className="mt-1 text-xs text-muted">
                      {o.provider === "complimentary" ? "Test order (no payment)" : `Paid ${formatPkr(o.price_minor)}`}{o.paid_at ? ` · ${when(o.paid_at)}` : ""}
                      {o.assigned ? ` · ${mine ? "You are reviewing" : `Reviewer: ${o.assigned.name ?? "—"}`}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {STATUS[o.status] && <Badge tone={STATUS[o.status][1]}>{o.status === "in_review" ? <PencilLine className="size-3" /> : o.status === "refunded" ? <Undo2 className="size-3" /> : o.status === "queued" ? <Clock className="size-3" /> : <BadgeCheck className="size-3" />}{STATUS[o.status][0]}</Badge>}
                    {o.decision && <span className="text-xs text-muted">{o.decision === "approved" ? "Lawyer approved" : "Lawyer revised"}</span>}
                    {(o.status === "queued" || o.status === "in_review") && (
                      <span className={cn("text-xs", due.late ? "font-semibold text-red-700" : due.soon ? "text-amber-700" : "text-muted")}>{due.text}</span>
                    )}
                    {o.completed_at && <span className="text-xs text-muted">Done {when(o.completed_at)}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge>Review</Badge>
                  {o.attestation !== "none" && <Badge tone="gold"><Stamp className="size-3" />{ATTEST[o.attestation]}</Badge>}
                  {o.posted && <Badge tone="gold"><MapPin className="size-3" />Post to {o.delivery.city ?? "—"}</Badge>}
                </div>
                {o.note && <p className="rounded-lg bg-navy-50 p-3 text-sm"><span className="font-medium">Customer&apos;s note:</span> {o.note}</p>}
                {o.posted && <p className="text-xs text-muted">Stamp paper: {o.stamp_paper_minor ? formatPkr(o.stamp_paper_minor) : `within the included value (${formatPkr(settings.stampIncludedMinor)})`}</p>}
                {o.ids.length > 0 && (
                  <div className="text-sm"><p className="mb-1 font-medium">ID documents</p>
                    <ul className="space-y-1">{o.ids.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-2"><span>{p.name}</span><Badge>{ID_LABEL[p.type]}</Badge>
                        <a className="text-xs text-navy-800 underline" href={`/api/paid-review/id-file?id=${p.id}&side=front`} target="_blank" rel="noopener">{p.type === "passport" ? "Photo page" : "Front"}</a>
                        {p.back && <a className="text-xs text-navy-800 underline" href={`/api/paid-review/id-file?id=${p.id}&side=back`} target="_blank" rel="noopener">Back</a>}
                      </li>))}</ul>
                    <p className="mt-1 text-xs text-muted">Deleted automatically 30 days after the order is finished.</p></div>
                )}
                {o.posted && o.status !== "refunded" && (
                  <p className="rounded-lg border border-line p-3 text-sm"><span className="font-medium">Deliver to:</span> {o.delivery.name} · <span dir="ltr">{o.delivery.phone}</span><br />
                    {o.delivery.address}, {o.delivery.city}{o.delivery.postcode ? ` ${o.delivery.postcode}` : ""}
                    {o.tracking_number && <><br /><span className="text-muted">Sent with {o.courier}, tracking <span dir="ltr">{o.tracking_number}</span></span></>}</p>
                )}
                {o.status === "reviewed" && o.attestation !== "none" && (
                  <form action={advancePaidReviewAction} className="flex flex-wrap items-center gap-2"><input type="hidden" name="order" value={o.id} /><input type="hidden" name="step" value="attested" />
                    <Button size="sm"><Stamp />Mark attested ({ATTEST[o.attestation].toLowerCase()})</Button>
                    <span className="text-xs text-muted">Print the reviewed version (Download → print view), attest it, then mark it here.</span></form>
                )}
                {o.posted && ((o.status === "attested") || (o.status === "reviewed" && o.attestation === "none")) && (
                  <form action={advancePaidReviewAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="order" value={o.id} /><input type="hidden" name="step" value="dispatched" />
                    <Input name="courier" required maxLength={60} placeholder="Courier (e.g. TCS, Leopards, Pakistan Post)" className="h-9 min-w-56 flex-1" />
                    <Input name="tracking" required maxLength={60} placeholder="Tracking number" className="h-9 w-44" />
                    <Button size="sm"><MapPin />Mark posted</Button></form>
                )}
                {o.status === "dispatched" && (
                  <form action={advancePaidReviewAction}><input type="hidden" name="order" value={o.id} /><input type="hidden" name="step" value="delivered" />
                    <Button size="sm" variant="outline"><BadgeCheck />Mark delivered</Button></form>
                )}
                {o.status_reason && o.status === "refunded" && <p className="text-xs text-muted">Reason: {o.status_reason}</p>}
                {["queued", "in_review", "reviewed", "attested"].includes(o.status) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {canReview && (o.status === "queued" || (o.status === "in_review" && (mine || isSuper))) && (
                      <form action={openPaidReviewAction}><input type="hidden" name="order" value={o.id} />
                        <Button size="sm"><PencilLine />{o.status === "queued" ? "Start review" : mine ? "Continue review" : "Take over review"}</Button></form>
                    )}
                    {isSuper && (
                      <details className="text-sm">
                        <summary className="cursor-pointer text-red-700">Refund…</summary>
                        <form action={refundPaidReviewAction} className="mt-2 flex flex-wrap gap-2">
                          <input type="hidden" name="order" value={o.id} />
                          <Input name="reason" required maxLength={300} placeholder="Reason (the customer sees this)" className="min-w-64" />
                          <Button size="sm" variant="outline">Mark refunded</Button>
                        </form>
                      </details>
                    )}
                  </div>
                )}
              </CardBody></Card></li>
            );
          })}
        </ul>
      )}

      {isSuper && (
        <Card><CardBody className="space-y-3">
          <h2 className="font-semibold text-navy-900">Prices and options</h2>
          <PaidReviewSettingsForm action={savePaidReviewSettingsAction} settings={settings} />
        </CardBody></Card>
      )}
      <p className="text-xs text-muted">Reviewers are admin users with the “Legal reviewer” role (Admin → Users). Each order opens a private review link that only the reviewer who started it can re-open.</p>
    </div>
  );
}
