import { createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutRequest, CheckoutSession, NormalizedEvent, NormalizedEventType, PaymentProvider } from "./types";

/**
 * Whop — recurring memberships (https://docs.whop.com).
 *
 * Setup (once, in the Whop dashboard):
 *   1. Create a product and a RECURRING plan (monthly, PKR 1,200 recommended) -> plan_...
 *   2. Developer -> API key (server only) and Webhook pointing at
 *      {APP_URL}/api/webhooks/whop with: payment.succeeded, payment.failed,
 *      membership.activated, membership.updated (and membership.deactivated if offered).
 *
 * Flow:
 *   - createCheckout: POST /checkout_configurations {plan_id, metadata, redirect_url}
 *     -> purchase_url. `metadata.subscription_ref` is OUR pending subscription id;
 *     Whop copies it onto the payment and the membership, so every later webhook
 *     (including monthly renewals) carries it back.
 *   - Webhooks use Standard Webhooks: headers webhook-id / webhook-timestamp /
 *     webhook-signature ("v1,<base64 HMAC-SHA256 of id.timestamp.body>"), keyed
 *     with the ws_ secret. Timestamps older than 5 minutes are refused.
 *   - Whop's payload shape depends on the webhook's pinned API version, so the
 *     parser accepts both the legacy shape (membership: {id}, plan: {id},
 *     numeric totals) and the current one (membership_id, variant_id, Money
 *     objects with a decimal `amount` string).
 *   Redirects are UI feedback only; webhooks are the source of truth.
 */

const API = {
  sandbox: "https://sandbox-api.whop.com/api/v1",
  production: "https://api.whop.com/api/v1",
} as const;

const TOLERANCE_SECONDS = 5 * 60;

/** Fields never persisted from provider payloads. */
const STRIP = /card|last4|brand|^bin$|expir|email|phone|name|address|billing_details|^ip$|ip_address|avatar|license/i;
const sanitize = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sanitize)
  : v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v).filter(([k]) => !STRIP.test(k)).map(([k, x]) => [k, sanitize(x)]))
    : v;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

/** Money in either shape: 1200, "1200.00", or {amount: "1200.00", currency: "pkr"}. Returns major units. */
function money(v: unknown): { major?: number; currency?: string } {
  const o = obj(v);
  if (o) return { major: o.amount !== undefined ? Number(o.amount) : undefined, currency: str(o.currency) };
  if (typeof v === "number" || typeof v === "string") return { major: Number(v) };
  return {};
}

export interface WhopConfig {
  env: "sandbox" | "production";
  apiKey: string;
  webhookSecret: string;
  planId: string;
  fetchImpl?: typeof fetch;
  now?: () => number;   // for tests
}

export class WhopProvider implements PaymentProvider {
  readonly id = "whop";
  readonly supportsRecurring = true;
  constructor(private cfg: WhopConfig) {}

  private get api() { return API[this.cfg.env]; }
  private get fetch() { return this.cfg.fetchImpl ?? fetch; }
  private headers() {
    return { Authorization: `Bearer ${this.cfg.apiKey}`, "Content-Type": "application/json" };
  }

  async createCheckout(req: CheckoutRequest): Promise<CheckoutSession> {
    if (!(req.providerPlanId || this.cfg.planId)) throw new Error("No Whop plan id: set it in Admin → Pricing or WHOP_PLAN_ID");
    const res = await this.fetch(`${this.api}/checkout_configurations`, {
      method: "POST",
      headers: { ...this.headers(), "Idempotency-Key": `checkout-${req.reference}-${Math.floor(Date.now() / 600_000)}` },
      body: JSON.stringify({
        plan_id: req.providerPlanId || this.cfg.planId,
        mode: "payment",
        redirect_url: req.returnUrl,
        metadata: { subscription_ref: req.reference, user_id: req.user.id },
      }),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new Error(`Whop checkout failed: ${res.status} ${detail}`);
    }
    const body = (await res.json()) as { id?: string; purchase_url?: string | null };
    if (!body.purchase_url) throw new Error("Whop checkout response had no purchase_url");
    const redirectUrl = body.purchase_url.startsWith("/") ? `https://whop.com${body.purchase_url}` : body.purchase_url;
    return { redirectUrl, providerReference: body.id };
  }

  /** Standard Webhooks verification. Accepts the ws_ secret as Whop issues it. */
  verifySignature(rawBody: string, headers: Headers): boolean {
    const id = headers.get("webhook-id");
    const ts = headers.get("webhook-timestamp");
    const sigHeader = headers.get("webhook-signature");
    if (!id || !ts || !sigHeader || !this.cfg.webhookSecret) return false;
    const t = Number(ts);
    const nowS = Math.floor((this.cfg.now?.() ?? Date.now()) / 1000);
    if (!Number.isFinite(t) || Math.abs(nowS - t) > TOLERANCE_SECONDS) return false;

    const signed = `${id}.${ts}.${rawBody}`;
    // Whop: the ws_ string itself is the HMAC key. Also accept the generic
    // Standard Webhooks convention (whsec_<base64>) in case the secret is issued that way.
    const keys: Buffer[] = [Buffer.from(this.cfg.webhookSecret, "utf8")];
    if (this.cfg.webhookSecret.startsWith("whsec_")) keys.push(Buffer.from(this.cfg.webhookSecret.slice(6), "base64"));
    const expected = keys.map((k) => createHmac("sha256", k).update(signed, "utf8").digest());

    for (const part of sigHeader.split(" ")) {
      const [version, sig] = part.split(",");
      if (version !== "v1" || !sig) continue;
      const got = Buffer.from(sig, "base64");
      if (expected.some((e) => e.length === got.length && timingSafeEqual(e, got))) return true;
    }
    return false;
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedEvent | null> {
    if (!this.verifySignature(rawBody, headers)) return null;
    const payload = JSON.parse(rawBody) as Obj;
    const rawType = str(payload.type) ?? "unknown";
    const d = obj(payload.data) ?? {};
    const meta = obj(d.metadata) ?? {};
    const isPayment = rawType.startsWith("payment.");
    const isMembership = rawType.startsWith("membership.");

    const membershipId = isMembership ? str(d.id) : (str(d.membership_id) ?? str(obj(d.membership)?.id));
    const planId = str(d.variant_id) ?? str(d.plan_id) ?? str(obj(d.plan)?.id);

    let type: NormalizedEventType = "ignored";
    if (rawType === "payment.succeeded") type = "payment.succeeded";
    else if (rawType === "payment.failed") type = "payment.failed";
    else if (rawType === "membership.activated") type = "subscription.created";
    else if (rawType === "membership.deactivated") type = "subscription.ended";
    else if (rawType === "membership.updated") {
      const status = str(d.status);
      if (status && ["canceled", "expired", "completed"].includes(status)) type = "subscription.ended";
      else if (status === "past_due" || status === "unresolved") type = "subscription.past_due";
      else if (d.cancel_at_period_end === true) type = "subscription.canceled";
    }

    // The plan is checked against the plan recorded on the subscription at checkout
    // (billing.decide), so a different Whop product can never unlock this app.

    // Amount check: compare the pre-tax subtotal with the plan when Whop charged PKR.
    // If the plan is priced in another currency the plan-id check above is the guard.
    let amountMinor: number | undefined;
    let currency: string | undefined;
    if (isPayment) {
      const sub = money(d.subtotal);
      const tot = money(d.total);
      const cur = (str(d.currency) ?? sub.currency ?? tot.currency)?.toUpperCase();
      const major = Number.isFinite(sub.major) ? sub.major : tot.major;
      if (cur === "PKR" && major !== undefined && Number.isFinite(major)) {
        amountMinor = Math.round(major * 100);
        currency = cur;
      }
    }

    const ts = str(payload.timestamp) ?? str(d.paid_at) ?? str(d.created_at);
    return {
      provider: this.id,
      // webhook-id is stable across Whop's retries: the idempotency key.
      eventId: headers.get("webhook-id") ?? str(payload.id) ?? "",
      type,
      rawType,
      reference: str(meta.subscription_ref),
      providerSubscriptionId: membershipId,
      providerPlanId: planId,
      transactionId: isPayment ? str(d.id) : undefined,
      amountMinor,
      currency,
      failureReason: str(d.failure_message) ?? str(d.decline_code),
      occurredAt: ts ? new Date(ts) : new Date(),
      sanitizedPayload: sanitize(payload) as Record<string, unknown>,
    };
  }

  /** Stop renewals; access continues to the end of the paid period. */
  async cancelSubscription(membershipId: string): Promise<void> {
    const res = await this.fetch(`${this.api}/memberships/${encodeURIComponent(membershipId)}/cancel`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ cancel_at_period_end: true }),
    });
    if (!res.ok) throw new Error(`Whop cancel failed: ${res.status}`);
  }
}
