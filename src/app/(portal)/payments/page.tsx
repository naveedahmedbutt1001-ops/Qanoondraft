import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { Badge, Card } from "@/components/ui/primitives";
import { formatDate, formatPkr } from "@/lib/utils";

export const metadata = { title: "Payment history" };

const TONE = { succeeded: "success", failed: "danger", pending: "warning", refunded: "neutral" } as const;

export default async function PaymentsPage() {
  const { user } = await getAccount();
  const supabase = await supabaseServer();
  const { data } = await supabase.from("payment_transactions")
    .select("id,provider,amount_minor,status,period_start,period_end,created_at,failure_reason")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false }).limit(100);

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Payment history</h1>
      <Card className="overflow-x-auto">
        {data?.length ? (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Period</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Method</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3">{formatDate(p.created_at)}</td>
                  <td className="px-5 py-3 font-medium">{formatPkr(p.amount_minor)}</td>
                  <td className="px-5 py-3 text-muted">{p.period_start && p.period_end ? `${formatDate(p.period_start)} – ${formatDate(p.period_end)}` : "—"}</td>
                  <td className="px-5 py-3"><Badge tone={TONE[p.status as keyof typeof TONE]}>{p.status}</Badge>{p.failure_reason && <span className="ml-2 text-xs text-muted">{p.failure_reason}</span>}</td>
                  <td className="px-5 py-3 capitalize text-muted">{p.provider.replace("_", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="p-10 text-center text-sm text-muted">No payments yet.</p>}
      </Card>
    </div>
  );
}
