import { notFound, redirect } from "next/navigation";
import { ManualTestProvider } from "@/lib/payments/manual-test";
import { formatPkr } from "@/lib/utils";

/**
 * DEVELOPMENT ONLY: stands in for the provider's hosted checkout. Its buttons
 * send a SIGNED webhook to our own webhook endpoint, so activation still goes
 * through signature verification and the billing service. 404 in production.
 */
export default async function TestCheckout({ searchParams }: { searchParams: Promise<{ reference?: string; amount?: string }> }) {
  if (process.env.NODE_ENV === "production" || process.env.PAYMENT_PROVIDER !== "manual_test") notFound();
  const { reference = "", amount = "120000" } = await searchParams;

  async function simulate(form: FormData) {
    "use server";
    if (process.env.NODE_ENV === "production") return;
    const provider = new ManualTestProvider(process.env.CRON_SECRET!, process.env.NEXT_PUBLIC_APP_URL!);
    const body = JSON.stringify({
      type: form.get("outcome") === "fail" ? "payment.failed" : "payment.succeeded",
      reference: String(form.get("reference")), amount: Number(form.get("amount")), txn: `test_${Date.now()}`,
    });
    await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/manual_test`, {
      method: "POST", body, headers: { "Content-Type": "application/json", "x-test-signature": provider.sign(body) },
    });
    redirect("/subscription?checkout=returned");
  }

  return (
    <div className="mx-auto mt-24 max-w-md rounded-xl border-2 border-dashed border-amber-400 bg-white p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-700">Development test checkout</p>
      <h1 className="mt-2 text-2xl font-semibold">Simulate payment of {formatPkr(Number(amount))}</h1>
      <p className="mt-2 text-sm text-gray-600">Sends a signed webhook to /api/webhooks/manual_test, exactly as a real provider would.</p>
      <form action={simulate} className="mt-6 flex gap-3">
        <input type="hidden" name="reference" value={reference} />
        <input type="hidden" name="amount" value={amount} />
        <button name="outcome" value="ok" className="rounded-lg bg-emerald-700 px-4 py-2 text-white">Payment succeeds</button>
        <button name="outcome" value="fail" className="rounded-lg bg-red-700 px-4 py-2 text-white">Payment fails</button>
      </form>
    </div>
  );
}
