import Link from "next/link";
import { AlertTriangle, BadgeCheck, Clock, PencilLine, Undo2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { getPaidReviewSettings, orderPayments } from "@/lib/paid-review";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input } from "@/components/ui/primitives";
import { PaidReviewSettingsForm } from "@/components/admin/paid-review-settings";
import { cn, formatPkr } from "@/lib/utils";
import { openPaidReviewAction, refundPaidReviewAction, savePaidReviewSettingsAction } from "./actions";

export const metadata = { title: "Admin · Paid reviews" };
export const dynamic = "force-dynamic";

type Order = {
  id: string; status: string; price_minor: number; provider: string; note: string | null;
  paid_at: string | null; due_at: string | null; completed_at: string | null; created_at: string; status_reason: string | null;
  document: { id: string; title: string; language: string };
  customer: { id: string; name: string | null; email: string | null };
  assigned: { id: string; name: string | null } | null;
  decision: "approved" | "changes_requested" | null;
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
        <p className="mt-1 text-sm text-muted">Customers pay {formatPkr(settings.priceMinor)} for one of your lawyers to review a document within {settings.turnaroundText}. Start an order to open it in the review editor: edit the wording, highlight and comment, then approve or request a revision. The customer is notified and your wording is applied to their document.</p>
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
                    {o.status === "queued" && <Badge tone="warning"><Clock className="size-3" />Waiting</Badge>}
                    {o.status === "in_review" && <Badge tone="gold"><PencilLine className="size-3" />In review</Badge>}
                    {o.status === "completed" && <Badge tone="success"><BadgeCheck className="size-3" />{o.decision === "changes_requested" ? "Revision requested" : "Approved"}</Badge>}
                    {o.status === "refunded" && <Badge tone="neutral"><Undo2 className="size-3" />Refunded</Badge>}
                    {(o.status === "queued" || o.status === "in_review") && (
                      <span className={cn("text-xs", due.late ? "font-semibold text-red-700" : due.soon ? "text-amber-700" : "text-muted")}>{due.text}</span>
                    )}
                    {o.completed_at && <span className="text-xs text-muted">Done {when(o.completed_at)}</span>}
                  </div>
                </div>
                {o.note && <p className="rounded-lg bg-navy-50 p-3 text-sm"><span className="font-medium">Customer&apos;s note:</span> {o.note}</p>}
                {o.status_reason && o.status === "refunded" && <p className="text-xs text-muted">Reason: {o.status_reason}</p>}
                {(o.status === "queued" || o.status === "in_review") && (
                  <div className="flex flex-wrap items-center gap-2">
                    {canReview && (o.status === "queued" || mine || isSuper) && (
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
          <h2 className="font-semibold text-navy-900">Price and turnaround</h2>
          <PaidReviewSettingsForm action={savePaidReviewSettingsAction} settings={settings} />
        </CardBody></Card>
      )}
      <p className="text-xs text-muted">Reviewers are admin users with the “Legal reviewer” role (Admin → Users). Each order opens a private review link that only the reviewer who started it can re-open.</p>
    </div>
  );
}
