import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutRequest, CheckoutSession, NormalizedEvent, NormalizedEventType, PaymentProvider } from "./types";

/**
 * Safepay (SBP-licensed Pakistani PSP) — Subscriptions.
 *
 * Flow (per Safepay's subscription docs):
 *   1. A monthly PKR plan is created once in the Safepay dashboard/SDK -> plan_...
 *   2. Server obtains a short-lived auth token:
 *        POST {api}/client/passport/v1/token  (header X-SFPY-MERCHANT-SECRET)
 *   3. User is redirected to {checkout}/checkout/auth/login?plan_id&auth_token&env&redirect_url&cancel_url
 *      and saves a card; Safepay then charges it each interval.
 *   4. Webhooks (signed: X-SFPY-SIGNATURE = hex HMAC-SHA512 of the raw body)
 *        subscription.created, subscription.payment.succeeded (activation/renewal),
 *        subscription.payment.failed, subscription.unpaid, subscription.canceled,
 *        subscription.ended, ...
 *   Redirects are UI feedback only; webhooks are the source of truth.
 *
 * TO CONFIRM WITH SAFEPAY DURING MERCHANT ONBOARDING (marked VERIFY below):
 *   - how our `reference` is attached at checkout and echoed in webhooks
 *   - the API endpoint to cancel a subscription
 *   - exact amount/currency fields on subscription.payment.succeeded
 */

const HOSTS = {
  sandbox: { api: "https://sandbox.api.getsafepay.com", checkout: "https://sandbox.api.getsafepay.com", embedded: "https://sandbox.api.getsafepay.com/embedded/" },
  production: { api: "https://api.getsafepay.com", checkout: "https://getsafepay.com", embedded: "https://getsafepay.com/embedded/" },
} as const;

/**
 * One-off payments (paid lawyer review), per Safepay's express checkout and @sfpy/node-core:
 *   1. POST {api}/order/payments/v3/  (X-SFPY-MERCHANT-SECRET) with merchant_api_key (public key),
 *      intent, mode "payment", currency, amount in paisa, metadata {source, order_id}
 *      -> data.tracker.token (track_...)
 *   2. redirect to {embedded}?environment&tbt&tracker&source=hosted&order_id&redirect_url&cancel_url
 *   3. webhook "payment.succeeded" carries data.tracker, amount, currency, metadata.order_id;
 *      GET {api}/reporter/api/v1/payments/{tracker} shows state TRACKER_ENDED once paid.
 */

const EVENT_MAP: Record<string, NormalizedEventType> = {
  "subscription.created": "subscription.created",
  "subscription.payment.succeeded": "payment.succeeded",
  "subscription.payment.failed": "payment.failed",
  "subscription.unpaid": "subscription.past_due",
  "subscription.canceled": "subscription.canceled",
  "subscription.ended": "subscription.ended",
};

/** Fields never persisted from provider payloads. */
const STRIP = /card|pan|bin|last4|expiry|cvv|email|phone|name|address|merchant_api_key/i;
const sanitize = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sanitize)
  : v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v).filter(([k]) => !STRIP.test(k)).map(([k, x]) => [k, sanitize(x)]))
    : v;

export interface SafepayConfig {
  env: "sandbox" | "production";
  secretKey: string;
  webhookSecret: string;
  planId: string;
  /** Public API key (merchant_api_key), needed for one-off payments. */
  publicKey?: string;
  fetchImpl?: typeof fetch;
}

export interface OrderCheckoutRequest { orderId: string; amountMinor: number; returnUrl: string; cancelUrl: string }

export class SafepayProvider implements PaymentProvider {
  readonly id = "safepay";
  readonly supportsRecurring = true;
  private token?: { value: string; expiresAt: number };
  constructor(private cfg: SafepayConfig) {}

  private get hosts() { return HOSTS[this.cfg.env]; }
  private get fetch() { return this.cfg.fetchImpl ?? fetch; }

  private async authToken(): Promise<string> {
    // Cached with a 5-minute safety margin (tokens last about an hour).
    if (this.token && this.token.expiresAt > Date.now() + 5 * 60_000) return this.token.value;
    const res = await this.fetch(`${this.hosts.api}/client/passport/v1/token`, {
      method: "POST",
      headers: { "X-SFPY-MERCHANT-SECRET": this.cfg.secretKey, "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Safepay token request failed: ${res.status}`);
    const body = (await res.json()) as { data?: string };
    if (!body.data) throw new Error("Safepay token missing in response");
    this.token = { value: body.data, expiresAt: Date.now() + 55 * 60_000 };
    return body.data;
  }

  async createCheckout(req: CheckoutRequest): Promise<CheckoutSession> {
    const url = new URL("/checkout/auth/login", this.hosts.checkout);
    const planId = req.providerPlanId || this.cfg.planId;
    if (!planId) throw new Error("No Safepay plan id: set it in Admin → Pricing or SAFEPAY_PLAN_ID");
    url.searchParams.set("plan_id", planId);
    url.searchParams.set("auth_token", await this.authToken());
    url.searchParams.set("env", this.cfg.env);
    url.searchParams.set("redirect_url", req.returnUrl);
    url.searchParams.set("cancel_url", req.cancelUrl);
    // Safepay's subscription link builder takes `reference` (our pending subscription id),
    // which subscription webhooks echo as data.reference. Confirm once in sandbox (docs/SAFEPAY.md).
    url.searchParams.set("reference", req.reference);
    return { redirectUrl: url.toString() };
  }

  get supportsOrders() { return !!this.cfg.publicKey; }

  /** Start a one-off payment. Returns the checkout address and the tracker to store with the order. */
  async createOrderCheckout(req: OrderCheckoutRequest): Promise<{ redirectUrl: string; tracker: string }> {
    if (!this.cfg.publicKey) throw new Error("SAFEPAY_PUBLIC_KEY is not set");
    const res = await this.fetch(`${this.hosts.api}/order/payments/v3/`, {
      method: "POST",
      headers: { "X-SFPY-MERCHANT-SECRET": this.cfg.secretKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_api_key: this.cfg.publicKey, intent: "CYBERSOURCE", mode: "payment", currency: "PKR",
        amount: req.amountMinor, metadata: { source: "hosted", order_id: req.orderId },
      }),
    });
    if (!res.ok) throw new Error(`Safepay payment session failed: ${res.status}`);
    const body = (await res.json()) as { data?: { tracker?: { token?: string } } };
    const tracker = body.data?.tracker?.token;
    if (!tracker) throw new Error("Safepay tracker missing in response");
    const url = new URL(this.hosts.embedded);
    for (const [k, v] of Object.entries({
      environment: this.cfg.env, tbt: await this.authToken(), tracker, source: "hosted",
      order_id: req.orderId, redirect_url: req.returnUrl, cancel_url: req.cancelUrl,
    })) url.searchParams.set(k, v);
    return { redirectUrl: url.toString(), tracker };
  }

  /** Ask Safepay whether a one-off payment session has been paid (true / false / null when unknown). */
  async trackerPaid(tracker: string): Promise<boolean | null> {
    try {
      const res = await this.fetch(`${this.hosts.api}/reporter/api/v1/payments/${encodeURIComponent(tracker)}`, {
        headers: { "X-SFPY-MERCHANT-SECRET": this.cfg.secretKey },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: Record<string, unknown> };
      const d = body.data ?? {};
      const t = (d.tracker && typeof d.tracker === "object" ? d.tracker : d) as { state?: string; token?: string };
      if (t.token && t.token !== tracker) return false;
      return typeof t.state === "string" ? t.state === "TRACKER_ENDED" : null;
    } catch {
      return null;
    }
  }

  verifySignature(rawBody: string, signature: string | null): boolean {
    if (!signature || !this.cfg.webhookSecret) return false;
    const expected = createHmac("sha512", this.cfg.webhookSecret).update(rawBody, "utf8").digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedEvent | null> {
    if (!this.verifySignature(rawBody, headers.get("x-sfpy-signature"))) return null;
    // Envelope seen as {id, type, data} or {event: {id, type}, data}; accept both.
    const payload = JSON.parse(rawBody) as {
      id?: string; type?: string; token?: string; created_at?: string;
      event?: { id?: string; type?: string; created_at?: string };
      data?: Record<string, unknown>;
    };
    const type = payload.event?.type ?? payload.type ?? "unknown";
    const d = payload.data ?? {};
    const str = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : undefined);
    const amount = d.amount !== undefined ? Number(d.amount) : undefined;   // VERIFY: lowest unit (paisa)
    const meta = (d.metadata && typeof d.metadata === "object" ? d.metadata : {}) as Record<string, unknown>;
    // A one-off payment (not a subscription charge): "payment.succeeded" with our order id in metadata.
    const order = type === "payment.succeeded" && typeof d.tracker === "string";

    return {
      provider: this.id,
      // Event token if present, else a stable hash of the body (idempotency key).
      eventId: headers.get("x-sfpy-event-id") ?? payload.event?.id ?? payload.id ?? payload.token
        ?? createHash("sha256").update(rawBody).digest("hex"),
      type: order ? "order.paid" : EVENT_MAP[type] ?? "ignored",
      rawType: type,
      reference: order ? (typeof meta.order_id === "string" ? meta.order_id : undefined) : str("reference"),
      orderTracker: order ? str("tracker") : undefined,
      providerSubscriptionId: str("subscription_id") ?? str("sub_id")
        ?? (type.startsWith("subscription.") && type !== "subscription.payment.succeeded" ? str("id") : undefined),
      // Every documented subscription payload carries plan_id: billing rejects payments for any other plan.
      providerPlanId: str("plan_id"),
      transactionId: str("transaction_id") ?? str("tracker"),
      amountMinor: Number.isFinite(amount) ? amount : undefined,
      currency: str("currency"),
      failureReason: str("reason") ?? str("failure_reason"),
      occurredAt: new Date(payload.event?.created_at ?? payload.created_at ?? Date.now()),
      sanitizedPayload: sanitize(payload) as Record<string, unknown>,
    };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    // VERIFY: endpoint path from Safepay API reference (apidocs.getsafepay.com).
    const res = await this.fetch(
      `${this.hosts.api}/client/subscriptions/v1/${encodeURIComponent(providerSubscriptionId)}/cancel`,
      { method: "POST", headers: { "X-SFPY-MERCHANT-SECRET": this.cfg.secretKey } },
    );
    if (!res.ok) throw new Error(`Safepay cancel failed: ${res.status}`);
  }
}
