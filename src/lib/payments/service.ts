import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { decide, type PlanTerms, type SubscriptionState } from "./billing";
import type { NormalizedEvent } from "./types";

type SubRow = {
  id: string; user_id: string; status: SubscriptionState["status"]; provider_subscription_id: string | null;
  current_period_start: string | null; current_period_end: string | null; cancel_at_period_end: boolean;
  updated_at: string; agreed_price_minor: number | null; provider_plan_id: string | null; subscription_plans: { price_minor: number; currency: string; interval_months: number };
};

const SELECT = "id,user_id,status,provider_subscription_id,current_period_start,current_period_end,cancel_at_period_end,updated_at,agreed_price_minor,provider_plan_id,subscription_plans(price_minor,currency,interval_months)";

/**
 * Apply one VERIFIED provider event. Idempotent: replays return "duplicate".
 * Retries on optimistic-lock conflicts (two webhooks racing).
 */
export async function applyVerifiedEvent(ev: NormalizedEvent): Promise<"applied" | "duplicate" | "ignored" | "rejected" | "unmatched"> {
  const db = supabaseAdmin();

  for (let attempt = 0; attempt < 3; attempt++) {
    // Match by our reference first, then by the provider's subscription id.
    let row: SubRow | null = null;
    if (ev.reference && /^[0-9a-f-]{36}$/i.test(ev.reference)) {
      const r = await db.from("subscriptions").select(SELECT).eq("id", ev.reference).eq("provider", ev.provider).maybeSingle();
      row = r.data as unknown as SubRow | null;
    }
    if (!row && ev.providerSubscriptionId) {
      const r = await db.from("subscriptions").select(SELECT).eq("provider", ev.provider).eq("provider_subscription_id", ev.providerSubscriptionId).maybeSingle();
      row = r.data as unknown as SubRow | null;
    }
    if (!row) {
      await db.rpc("record_unapplied_event", { p_provider: ev.provider, p_event_id: ev.eventId, p_event_type: ev.rawType, p_payload: ev.sanitizedPayload, p_error: "no matching subscription" });
      logger.warn("billing.unmatched_event", { provider: ev.provider, type: ev.rawType });
      return "unmatched";
    }

    const state: SubscriptionState = {
      id: row.id, userId: row.user_id, status: row.status, providerSubscriptionId: row.provider_subscription_id,
      currentPeriodStart: row.current_period_start ? new Date(row.current_period_start) : null,
      currentPeriodEnd: row.current_period_end ? new Date(row.current_period_end) : null,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      agreedPriceMinor: row.agreed_price_minor, providerPlanId: row.provider_plan_id,
    };
    const plan: PlanTerms = {
      amountMinor: row.subscription_plans.price_minor, currency: row.subscription_plans.currency,
      intervalMonths: row.subscription_plans.interval_months,
    };
    const d = decide(state, ev, plan);

    if (d.kind === "noop") return "ignored";
    if (d.kind === "reject") {
      await db.rpc("record_unapplied_event", { p_provider: ev.provider, p_event_id: ev.eventId, p_event_type: ev.rawType, p_payload: ev.sanitizedPayload, p_error: d.reason });
      logger.error("billing.rejected_event", { provider: ev.provider, type: ev.rawType, reason: d.reason, subscription: row.id });
      return "rejected";
    }

    const { data, error } = await db.rpc("apply_billing_event", {
      p_provider: ev.provider, p_event_id: ev.eventId, p_event_type: ev.rawType, p_payload: ev.sanitizedPayload,
      p_subscription_id: row.id, p_expected_updated: row.updated_at,
      p_next: {
        status: d.next.status, provider_subscription_id: d.next.providerSubscriptionId,
        current_period_start: d.next.currentPeriodStart?.toISOString() ?? null,
        current_period_end: d.next.currentPeriodEnd?.toISOString() ?? null,
        cancel_at_period_end: d.next.cancelAtPeriodEnd,
      },
      p_ledger: d.ledger ? {
        status: d.ledger.status, provider_reference: d.ledger.providerReference, amount_minor: d.ledger.amountMinor,
        currency: d.ledger.currency, period_start: d.ledger.periodStart?.toISOString() ?? null,
        period_end: d.ledger.periodEnd?.toISOString() ?? null, failure_reason: d.ledger.failureReason ?? null,
      } : null,
      p_audit_action: d.audit,
    });
    if (error?.code === "40001") continue;   // raced with another event: reload and retry
    if (error) throw new Error(`apply_billing_event failed: ${error.message}`);
    logger.info("billing.applied", { provider: ev.provider, type: ev.rawType, result: data, subscription: row.id });
    return data as "applied" | "duplicate";
  }
  throw new Error("apply_billing_event: too many concurrent updates");
}
