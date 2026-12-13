import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { activeProvider } from "@/lib/payments/registry";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Start a subscription checkout. Creates (or reuses) a PENDING subscription
 * row whose id is the reference sent to the provider. Nothing here grants
 * access: only a verified webhook does.
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== env().NEXT_PUBLIC_APP_URL) return NextResponse.json({ error: "bad origin" }, { status: 403 });

  if (env().PAYMENT_PROVIDER === "none") return NextResponse.json({ error: "Online payment is not available yet." }, { status: 503 });
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!user.email_confirmed_at) return NextResponse.json({ error: "verify your email first" }, { status: 403 });
  if (!(await rateLimit(`checkout:${user.id}`, 5, 600))) return NextResponse.json({ error: "too many attempts" }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { plan?: unknown; categories?: unknown };
  const code = typeof body.plan === "string" && /^[a-z0-9-]{2,60}$/.test(body.plan) ? body.plan : "monthly";

  const db = supabaseAdmin();
  const provider = activeProvider();
  const { data: plan } = await db.from("subscription_plans").select("id,code,name,scope,choose_count,price_minor,currency,interval_months,provider_plan_ids")
    .eq("code", code).eq("is_active", true).maybeSingle();
  if (!plan) return NextResponse.json({ error: "This plan isn't available." }, { status: 404 });

  // Don't sell a plan the user already has, or a category plan to someone with full access.
  const { data: access } = await supabase.rpc("my_access");
  const acc = (access ?? {}) as { plans?: { plan_id: string; scope: string; status: string }[]; categories?: string[] };
  const held = acc.plans ?? [];
  if (plan.scope !== "choose" && held.some((p) => p.plan_id === plan.id && p.status !== "canceled")) return NextResponse.json({ error: "You already have this plan." }, { status: 409 });
  if (plan.scope !== "all" && held.some((p) => p.scope === "all")) return NextResponse.json({ error: "Your full plan already covers these documents." }, { status: 409 });

  // "Pick a category" plans: the customer's pick must be on offer and not already unlocked.
  let chosen: string[] | null = null;
  if (plan.scope === "choose") {
    const want = Array.isArray(body.categories) ? [...new Set(body.categories.filter((c): c is string => typeof c === "string" && UUID.test(c)))] : [];
    const count = plan.choose_count ?? 1;
    if (want.length !== count) return NextResponse.json({ error: count === 1 ? "Choose a category first." : `Choose ${count} different categories first.` }, { status: 400 });
    const { data: offered } = await db.rpc("plan_choice_categories", { p_plan: plan.id });
    const offer = new Set(((offered ?? []) as unknown[]).map((r) => (typeof r === "string" ? r : (r as Record<string, string>).plan_choice_categories)));
    if (want.some((c) => !offer.has(c))) return NextResponse.json({ error: "That category isn't offered on this plan." }, { status: 400 });
    if (want.some((c) => (acc.categories ?? []).includes(c))) return NextResponse.json({ error: "You already have access to that category." }, { status: 409 });
    chosen = want.sort();
  }

  const providerPlanId = ((plan.provider_plan_ids ?? {}) as Record<string, string>)[provider.id]
    || (provider.id === "whop" ? env().WHOP_PLAN_ID : provider.id === "safepay" ? env().SAFEPAY_PLAN_ID : "") || null;
  const terms = { provider: provider.id, agreed_price_minor: plan.price_minor, provider_plan_id: providerPlanId, chosen_categories: chosen };

  // Reuse an existing pending attempt, so retries don't pile up rows.
  const { data: pendings } = await db.from("subscriptions").select("id,chosen_categories")
    .eq("user_id", user.id).eq("plan_id", plan.id).eq("status", "pending");
  const same = (pendings ?? []).find((p) => JSON.stringify([...((p.chosen_categories as string[] | null) ?? [])].sort()) === JSON.stringify(chosen ?? []));
  let reference = (same ?? (pendings ?? [])[0])?.id as string | undefined;
  if (!reference) {
    const { data: created, error } = await db.from("subscriptions")
      .insert({ user_id: user.id, plan_id: plan.id, status: "pending", ...terms })
      .select("id").single();
    if (error || !created) {
      logger.error("checkout.create_pending_failed", { error: error?.message });
      return NextResponse.json({ error: "could not start checkout" }, { status: 500 });
    }
    reference = created.id;
  } else {
    const { error } = await db.from("subscriptions").update(terms).eq("id", reference);
    if (error) {
      logger.error("checkout.update_pending_failed", { error: error.message });
      return NextResponse.json({ error: "could not start checkout" }, { status: 500 });
    }
  }

  const { data: profile } = await supabase.from("user_profiles").select("full_name").eq("id", user.id).single();
  const app = env().NEXT_PUBLIC_APP_URL;
  try {
    const session = await provider.createCheckout({
      reference: reference!,
      user: { id: user.id, email: user.email!, name: profile?.full_name ?? "" },
      plan: { code: plan.code, amountMinor: plan.price_minor, currency: "PKR", intervalMonths: plan.interval_months },
      providerPlanId: providerPlanId ?? undefined,
      returnUrl: `${app}/subscription?checkout=returned`,
      cancelUrl: `${app}/subscription?checkout=cancelled`,
    });
    await db.from("audit_logs").insert({ actor_id: user.id, action: "checkout.started", entity_type: "subscription", entity_id: reference, metadata: { provider: provider.id, plan: plan.code, categories: chosen } });
    return NextResponse.json({ redirectUrl: session.redirectUrl });
  } catch (e) {
    logger.error("checkout.provider_failed", { provider: provider.id, error: String(e) });
    return NextResponse.json({ error: "payment provider unavailable, please try again" }, { status: 502 });
  }
}
