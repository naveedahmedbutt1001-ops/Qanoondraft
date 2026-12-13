import type { NormalizedEvent } from "./types";

/**
 * Pure billing state machine: given the current subscription row and a
 * VERIFIED provider event, compute the new row and the ledger entry.
 * No I/O here, so every rule is unit-tested.
 */

export type SubStatus = "pending" | "active" | "past_due" | "canceled" | "expired";

export interface SubscriptionState {
  id: string;
  userId: string;
  status: SubStatus;
  providerSubscriptionId: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  /** Price this subscriber agreed to (kept when the admin changes the price). */
  agreedPriceMinor?: number | null;
  /** Provider plan chosen at checkout; events for any other plan are refused. */
  providerPlanId?: string | null;
}

export interface PlanTerms { amountMinor: number; currency: string; intervalMonths: number }

export interface LedgerEntry {
  status: "succeeded" | "failed";
  providerReference: string;
  amountMinor: number;
  currency: string;
  periodStart?: Date;
  periodEnd?: Date;
  failureReason?: string;
}

export type BillingDecision =
  | { kind: "update"; next: SubscriptionState; ledger?: LedgerEntry; audit: string }
  | { kind: "noop"; reason: string }
  | { kind: "reject"; reason: string };   // suspicious: logged + alerted, never applied

/** Calendar-month add that clamps (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

export function decide(state: SubscriptionState, ev: NormalizedEvent, plan: PlanTerms, now = new Date()): BillingDecision {
  if (state.providerSubscriptionId && ev.providerSubscriptionId && state.providerSubscriptionId !== ev.providerSubscriptionId) {
    return { kind: "reject", reason: "provider subscription id does not match our record" };
  }
  if (ev.type !== "ignored" && state.providerPlanId && ev.providerPlanId && state.providerPlanId !== ev.providerPlanId) {
    return { kind: "reject", reason: `provider plan ${ev.providerPlanId} is not the plan bought (${state.providerPlanId})` };
  }
  const bindId = state.providerSubscriptionId ?? ev.providerSubscriptionId ?? null;
  const price = state.agreedPriceMinor ?? plan.amountMinor;

  switch (ev.type) {
    case "subscription.created":
      return { kind: "update", next: { ...state, providerSubscriptionId: bindId }, audit: "subscription.bound" };

    case "payment.succeeded": {
      if (!ev.transactionId) return { kind: "reject", reason: "payment event without transaction id" };
      // Amount and currency must match the plan when the provider reports them.
      if (ev.amountMinor !== undefined && ev.amountMinor !== price) {
        return { kind: "reject", reason: `amount ${ev.amountMinor} does not match price ${price}` };
      }
      if (ev.currency && ev.currency.toUpperCase() !== plan.currency) {
        return { kind: "reject", reason: `currency ${ev.currency} does not match plan ${plan.currency}` };
      }
      // Renewals extend from the end of a still-running period; otherwise from now.
      const start = state.currentPeriodEnd && state.currentPeriodEnd > now ? state.currentPeriodEnd : now;
      const end = addMonths(start, plan.intervalMonths);
      return {
        kind: "update",
        next: {
          ...state, providerSubscriptionId: bindId,
          status: state.cancelAtPeriodEnd ? "canceled" : "active",
          currentPeriodStart: state.currentPeriodStart && state.currentPeriodEnd && state.currentPeriodEnd > now ? state.currentPeriodStart : start,
          currentPeriodEnd: end,
        },
        ledger: {
          status: "succeeded", providerReference: ev.transactionId,
          amountMinor: ev.amountMinor ?? price, currency: plan.currency,
          periodStart: start, periodEnd: end,
        },
        audit: state.status === "pending" ? "subscription.activated" : "subscription.renewed",
      };
    }

    case "payment.failed":
      return {
        kind: "update",
        // A failed renewal does not cut off a period that is still paid.
        next: { ...state, providerSubscriptionId: bindId, status: state.status === "active" ? "past_due" : state.status },
        ledger: ev.transactionId ? {
          status: "failed", providerReference: ev.transactionId, amountMinor: ev.amountMinor ?? price,
          currency: plan.currency, failureReason: ev.failureReason ?? "declined",
        } : undefined,
        audit: "payment.failed",
      };

    case "subscription.past_due":
      return state.status === "active"
        ? { kind: "update", next: { ...state, status: "past_due" }, audit: "subscription.past_due" }
        : { kind: "noop", reason: "not active" };

    case "subscription.canceled":
      return {
        kind: "update",
        next: { ...state, status: state.currentPeriodEnd && state.currentPeriodEnd > now ? "canceled" : "expired", cancelAtPeriodEnd: true },
        audit: "subscription.canceled",
      };

    case "subscription.ended":
      return {
        kind: "update",
        next: { ...state, status: state.currentPeriodEnd && state.currentPeriodEnd > now ? "canceled" : "expired", cancelAtPeriodEnd: true },
        audit: "subscription.ended",
      };

    default:
      return { kind: "noop", reason: `ignored event ${ev.rawType}` };
  }
}
