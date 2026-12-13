import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Badge, Card, CardBody } from "@/components/ui/primitives";
import { CopyField } from "@/components/admin/pricing-form";
import { PlansManager, type AdminPlan } from "@/components/admin/plans-manager";
import { formatDate, formatPkr } from "@/lib/utils";

export const metadata = { title: "Admin · Pricing & payments" };
export const dynamic = "force-dynamic";

type Payment = { id: string; created_at: string; email: string | null; amount_minor: number; currency: string; status: string; provider: string; failure_reason: string | null };
type Problem = { received_at: string; provider: string; event_type: string; error: string };

const PROVIDERS: Record<string, string> = { none: "Off (free access only)", whop: "Whop", safepay: "Safepay", manual_test: "Test mode (development only)" };

export default async function PricingPage() {
  const account = await requireAdmin(["super_admin", "support"]);
  const isSuper = account.roles.includes("super_admin");
  const db = await supabaseServer();
  const [{ data: plan }, { data: plans }, { data: cats }, { data: payments }, { data: problems }] = await Promise.all([
    db.from("subscription_plans").select("name,price_minor,features,is_active,provider_plan_ids").eq("code", "monthly").maybeSingle(),
    db.rpc("admin_list_plans"),
    db.from("document_categories").select("id,name_en,parent_id").order("sort_order"),
    db.rpc("admin_recent_payments", { p_limit: 25 }),
    db.rpc("admin_webhook_problems", { p_limit: 10 }),
  ]);

  // Show only whether things are configured, never the values.
  const provider = process.env.PAYMENT_PROVIDER ?? "none";
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const ids = (plan?.provider_plan_ids ?? {}) as Record<string, string>;
  const conn = provider === "whop"
    ? { label: "Whop", key: !!process.env.WHOP_API_KEY, keyLabel: "Whop API key", secret: !!process.env.WHOP_WEBHOOK_SECRET,
        env: process.env.WHOP_ENV ?? "production", planId: ids.whop ?? process.env.WHOP_PLAN_ID ?? "" }
    : provider === "safepay"
    ? { label: "Safepay", key: !!process.env.SAFEPAY_SECRET_KEY, keyLabel: "Safepay secret key", secret: !!process.env.SAFEPAY_WEBHOOK_SECRET,
        env: process.env.SAFEPAY_ENV ?? "sandbox", planId: ids.safepay ?? process.env.SAFEPAY_PLAN_ID ?? "" }
    : null;
  const Yes = ({ ok }: { ok: boolean }) => <Badge tone={ok ? "success" : "danger"}>{ok ? "set" : "missing"}</Badge>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Plans &amp; payments</h1>
        <p className="mt-1 text-sm text-muted">Create and price plans (everything, or single categories), check the payment connection, and see recent payments.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {plans ? <PlansManager plans={plans as AdminPlan[]} categories={cats ?? []} canEdit={isSuper}
              provider={conn ? { id: provider, label: conn.label } : null} />
            : <Alert tone="error">Could not load plans. Has migration 0009_plans_and_ai.sql been run?</Alert>}
        </div>

        <Card className="h-fit"><CardBody className="space-y-4">
          <h2 className="font-semibold text-navy-900">Payment connection</h2>
          <div className="flex items-center justify-between text-sm"><span>Online payments</span>
            <Badge tone={provider === "none" ? "neutral" : "success"}>{PROVIDERS[provider] ?? provider}</Badge></div>
          {conn && (<>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between"><span>{conn.keyLabel}</span><Yes ok={conn.key} /></div>
              <div className="flex justify-between"><span>Webhook secret</span><Yes ok={conn.secret} /></div>
              <div className="flex justify-between"><span>Plan ID</span><Yes ok={!!conn.planId} /></div>
              <div className="flex justify-between"><span>Mode</span><Badge tone={conn.env === "production" ? "success" : "warning"}>{conn.env}</Badge></div>
            </div>
            <CopyField label={`Webhook URL to add in ${conn.label} → Developers → ${provider === "safepay" ? "Endpoints" : "Webhooks"}`} value={`${app}/api/webhooks/${provider}`} />
          </>)}
          {provider === "none" && (
            <p className="text-xs text-muted">Payments are switched off. To turn on Safepay, set <code>PAYMENT_PROVIDER=safepay</code> and the <code>SAFEPAY_*</code> keys in your hosting environment, then restart the app (see docs/SAFEPAY.md).</p>
          )}
        </CardBody></Card>
      </div>

      <Card id="payments"><CardBody>
        <h2 className="mb-3 font-semibold text-navy-900">Recent payments</h2>
        {payments?.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="py-2 pe-4">Date</th><th className="py-2 pe-4">Customer</th><th className="py-2 pe-4">Amount</th><th className="py-2 pe-4">Status</th><th className="py-2">Via</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(payments as Payment[]).map((p) => (
                <tr key={p.id}>
                  <td className="py-2 pe-4 text-muted">{formatDate(p.created_at)}</td>
                  <td className="py-2 pe-4">{p.email ?? "—"}</td>
                  <td className="py-2 pe-4">{formatPkr(p.amount_minor)}</td>
                  <td className="py-2 pe-4"><Badge tone={p.status === "succeeded" ? "success" : p.status === "failed" ? "danger" : "neutral"}>{p.status}</Badge>
                    {p.failure_reason && <span className="ms-2 text-xs text-muted">{p.failure_reason}</span>}</td>
                  <td className="py-2 capitalize">{p.provider}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="text-sm text-muted">No payments yet.</p>}
      </CardBody></Card>

      {!!problems?.length && (
        <Card id="problems"><CardBody>
          <h2 className="font-semibold text-navy-900">Payment notifications that need a look</h2>
          <p className="mb-3 text-xs text-muted">Signed messages from the payment provider that couldn&apos;t be applied, e.g. a payment for a different product or price. Nobody was given access because of them.</p>
          <ul className="divide-y divide-line text-sm">
            {(problems as Problem[]).map((p, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span><code className="text-xs">{p.event_type}</code> <span className="text-muted">— {p.error}</span></span>
                <span className="text-xs text-muted">{p.provider} · {formatDate(p.received_at)}</span>
              </li>
            ))}
          </ul>
        </CardBody></Card>
      )}
    </div>
  );
}
