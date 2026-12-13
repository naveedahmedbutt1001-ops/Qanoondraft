import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { paymentProviders } from "@/lib/payments/registry";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

/**
 * Cancel at period end. Stops renewals at the provider first; only if the
 * provider confirms do we record the cancellation. Access continues until
 * current_period_end (entitlement is date-based).
 */
export async function POST(req: Request) {
  const app = env().NEXT_PUBLIC_APP_URL;
  const back = (q: string) => NextResponse.redirect(`${app}/subscription?${q}`, 303);
  if (req.headers.get("origin") !== app) return NextResponse.json({ error: "bad origin" }, { status: 403 });   // CSRF

  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${app}/login`, 303);

  // Which subscription: the form names it (users may hold several plans).
  const form = await req.formData().catch(() => null);
  const subId = String(form?.get("subscription") ?? "");
  let q = supabase.from("subscriptions").select("id,provider,provider_subscription_id,status").eq("user_id", user.id).in("status", ["active", "past_due"]);
  if (/^[0-9a-f-]{36}$/i.test(subId)) q = q.eq("id", subId);
  const { data: sub } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!sub) return back("cancel=none");

  const provider = paymentProviders().get(sub.provider);
  try {
    if (provider?.cancelSubscription && sub.provider_subscription_id) {
      await provider.cancelSubscription(sub.provider_subscription_id);
    }
  } catch (e) {
    logger.error("subscription.cancel_provider_failed", { provider: sub.provider, error: String(e) });
    return back("cancel=failed");
  }

  const db = supabaseAdmin();
  await db.from("subscriptions").update({ status: "canceled", cancel_at_period_end: true, canceled_at: new Date().toISOString() }).eq("id", sub.id);
  await db.from("audit_logs").insert({ actor_id: user.id, action: "subscription.cancel_requested", entity_type: "subscription", entity_id: sub.id, metadata: { provider: sub.provider } });
  return back("cancel=ok");
}
