/**
 * Payment verification and billing rules (acceptance tests 2 and 10, logic level).
 * Run: npm run test:payments
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { SafepayProvider } from "../src/lib/payments/safepay";
import { addMonths, decide, type SubscriptionState } from "../src/lib/payments/billing";
import type { NormalizedEvent } from "../src/lib/payments/types";
import { decryptJson, encryptJson, keyring } from "../src/lib/crypto";
import { redact } from "../src/lib/logger";

const SECRET = "whsec_test_only";
const safepay = new SafepayProvider({ env: "sandbox", secretKey: "sk", webhookSecret: SECRET, planId: "plan_test" });
const sign = (body: string) => createHmac("sha512", SECRET).update(body).digest("hex");
const plan = { amountMinor: 120000, currency: "PKR", intervalMonths: 1 };
const NOW = new Date("2026-11-24T10:00:00Z");

const pending: SubscriptionState = {
  id: "11111111-1111-1111-1111-111111111111", userId: "u1", status: "pending", providerSubscriptionId: null,
  currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false,
};
const ev = (over: Partial<NormalizedEvent>): NormalizedEvent => ({
  provider: "safepay", eventId: "e1", type: "payment.succeeded", rawType: "subscription.payment.succeeded",
  reference: pending.id, providerSubscriptionId: "sub_1", transactionId: "txn_1", amountMinor: 120000,
  currency: "PKR", occurredAt: NOW, sanitizedPayload: {}, ...over,
});

test("Safepay webhook: valid signature is accepted and normalised", async () => {
  const body = JSON.stringify({
    type: "subscription.payment.succeeded", token: "evt_123",
    data: { reference: pending.id, subscription_id: "sub_1", transaction_id: "txn_1", amount: 120000, currency: "PKR", card: { last4: "4242" } },
  });
  const e = await safepay.verifyWebhook(body, new Headers({ "X-SFPY-SIGNATURE": sign(body) }));
  assert.ok(e);
  assert.equal(e.type, "payment.succeeded");
  assert.equal(e.eventId, "evt_123");
  assert.equal(e.providerSubscriptionId, "sub_1");
  assert.ok(!JSON.stringify(e.sanitizedPayload).includes("4242"), "card data stripped before storage");
});

test("Safepay webhook: forged or tampered payloads are rejected", async () => {
  const body = JSON.stringify({ type: "subscription.payment.succeeded", data: { reference: pending.id } });
  assert.equal(await safepay.verifyWebhook(body, new Headers()), null, "missing signature");
  assert.equal(await safepay.verifyWebhook(body, new Headers({ "X-SFPY-SIGNATURE": "00".repeat(64) })), null, "wrong signature");
  const tampered = body.replace(pending.id, "22222222-2222-2222-2222-222222222222");
  assert.equal(await safepay.verifyWebhook(tampered, new Headers({ "X-SFPY-SIGNATURE": sign(body) })), null, "body changed after signing");
});

test("TEST 2: verified payment activates a pending subscription for one month", () => {
  const d = decide(pending, ev({}), plan, NOW);
  assert.equal(d.kind, "update");
  if (d.kind !== "update") return;
  assert.equal(d.next.status, "active");
  assert.equal(d.next.currentPeriodEnd?.toISOString(), "2026-12-24T10:00:00.000Z");
  assert.equal(d.ledger?.status, "succeeded");
  assert.equal(d.audit, "subscription.activated");
});

test("renewal extends from the end of the running period, not from today", () => {
  const active = { ...pending, status: "active" as const, providerSubscriptionId: "sub_1",
    currentPeriodStart: new Date("2026-11-10T00:00:00Z"), currentPeriodEnd: new Date("2026-12-10T00:00:00Z") };
  const d = decide(active, ev({ transactionId: "txn_2" }), plan, NOW);
  assert.ok(d.kind === "update" && d.next.currentPeriodEnd?.toISOString() === "2027-01-10T00:00:00.000Z");
});

test("wrong amount, wrong currency or another subscription's event is rejected", () => {
  assert.equal(decide(pending, ev({ amountMinor: 100 }), plan, NOW).kind, "reject");
  assert.equal(decide(pending, ev({ currency: "USD" }), plan, NOW).kind, "reject");
  assert.equal(decide({ ...pending, providerSubscriptionId: "sub_other" }, ev({}), plan, NOW).kind, "reject");
  assert.equal(decide(pending, ev({ transactionId: undefined }), plan, NOW).kind, "reject");
});

test("failed renewal marks past_due but keeps the paid period", () => {
  const active = { ...pending, status: "active" as const, providerSubscriptionId: "sub_1",
    currentPeriodStart: new Date("2026-11-01T00:00:00Z"), currentPeriodEnd: new Date("2026-12-01T00:00:00Z") };
  const d = decide(active, ev({ type: "payment.failed", rawType: "subscription.payment.failed", transactionId: "txn_f" }), plan, NOW);
  assert.ok(d.kind === "update" && d.next.status === "past_due" && d.next.currentPeriodEnd === active.currentPeriodEnd);
});

test("TEST 10 (rules): cancel keeps access until period end", () => {
  const active = { ...pending, status: "active" as const, providerSubscriptionId: "sub_1",
    currentPeriodStart: new Date("2026-11-01T00:00:00Z"), currentPeriodEnd: new Date("2026-12-01T00:00:00Z") };
  const d = decide(active, ev({ type: "subscription.canceled", rawType: "subscription.canceled" }), plan, NOW);
  assert.ok(d.kind === "update" && d.next.status === "canceled" && d.next.cancelAtPeriodEnd);
  const lapsed = { ...active, currentPeriodEnd: new Date("2026-11-01T00:00:00Z") };
  const d2 = decide(lapsed, ev({ type: "subscription.ended", rawType: "subscription.ended" }), plan, NOW);
  assert.ok(d2.kind === "update" && d2.next.status === "expired");
});

test("addMonths clamps to month end", () => {
  assert.equal(addMonths(new Date("2027-01-31T00:00:00Z"), 1).toISOString(), "2027-02-28T00:00:00.000Z");
  assert.equal(addMonths(new Date("2028-01-31T00:00:00Z"), 1).toISOString(), "2028-02-29T00:00:00.000Z");
});

test("form data encryption round-trips, binds to owner, and rotates keys", () => {
  const k1 = Buffer.alloc(32, 1).toString("base64");
  const k2 = Buffer.alloc(32, 2).toString("base64");
  const secret = { principal_cnic: "35202-1234567-1" };
  const ct = encryptJson(secret, keyring(k1), "user-1");
  assert.ok(!ct.includes("35202"));
  assert.deepEqual(decryptJson(ct, keyring(k1), "user-1"), secret);
  assert.throws(() => decryptJson(ct, keyring(k1), "user-2"), "ciphertext bound to its owner");
  assert.deepEqual(decryptJson(ct, keyring(k2, k1), "user-1"), secret, "old key still readable after rotation");
});

test("logger redacts CNICs, phones and sensitive keys", () => {
  const out = JSON.stringify(redact({ note: "CNIC 35202-1234567-1, call 0300-1234567", password: "x", nested: { cnic: "1" } }));
  assert.ok(!out.includes("1234567-1") && !out.includes("0300-1234567") && !out.includes('"x"'));
  assert.ok(out.includes("35202-*******-1"));
});

test("Safepay: documented envelope shapes, event id, plan guard, checkout link", async () => {
  const nested = JSON.stringify({ event: { id: "evt_9", type: "subscription.payment.succeeded" },
    data: { reference: "ref-1", subscription_id: "sub_1", transaction_id: "txn_1", plan_id: "plan_other" } });
  const e = await safepay.verifyWebhook(nested, new Headers({ "X-SFPY-SIGNATURE": sign(nested) }));
  assert.equal(e?.type, "payment.succeeded");
  assert.equal(e?.eventId, "evt_9");
  assert.equal(e?.providerSubscriptionId, "sub_1");
  assert.equal(e?.providerPlanId, "plan_other");
  const bought: SubscriptionState = { ...pending, providerPlanId: "plan_test" };
  assert.equal(decide(bought, e!, plan, NOW).kind, "reject", "payment for another Safepay plan is refused");

  const flat = JSON.stringify({ id: "evt_10", type: "subscription.created", data: { reference: "ref-1", subscription_id: "sub_1", plan_id: "plan_test" } });
  const c = await safepay.verifyWebhook(flat, new Headers({ "X-SFPY-SIGNATURE": sign(flat), "X-SFPY-EVENT-ID": "hdr_1" }));
  assert.equal(c?.eventId, "hdr_1", "header event id preferred");
  assert.equal(c?.type, "subscription.created");

  const fake = (async (url: string) => {
    if (String(url).endsWith("/client/passport/v1/token")) return new Response(JSON.stringify({ data: "tok_abc" }));
    return new Response("{}");
  }) as unknown as typeof fetch;
  const sp = new SafepayProvider({ env: "sandbox", secretKey: "sk", webhookSecret: SECRET, planId: "plan_env", fetchImpl: fake });
  const s = await sp.createCheckout({ reference: "ref-1", user: { id: "u", email: "a@b.c", name: "A" },
    plan: { code: "monthly", amountMinor: 120000, currency: "PKR", intervalMonths: 1 }, providerPlanId: "plan_admin",
    returnUrl: "https://x/r", cancelUrl: "https://x/c" });
  const u = new URL(s.redirectUrl);
  assert.equal(u.pathname, "/checkout/auth/login");
  assert.equal(u.searchParams.get("plan_id"), "plan_admin", "plan id from Admin → Pricing wins");
  assert.equal(u.searchParams.get("auth_token"), "tok_abc");
  assert.equal(u.searchParams.get("reference"), "ref-1");
  assert.equal(u.searchParams.get("env"), "sandbox");
});

test("Safepay one-off payment (paid lawyer review): session, checkout link, webhook, status check", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fake = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/client/passport/v1/token")) return new Response(JSON.stringify({ data: "tbt_123" }));
    if (url.endsWith("/order/payments/v3/")) return new Response(JSON.stringify({ data: { tracker: { token: "track_abc" } } }));
    if (url.includes("/reporter/api/v1/payments/track_abc")) return new Response(JSON.stringify({ data: { tracker: { token: "track_abc", state: "TRACKER_ENDED" } } }));
    if (url.includes("/reporter/api/v1/payments/track_new")) return new Response(JSON.stringify({ data: { tracker: { token: "track_new", state: "TRACKER_STARTED" } } }));
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  const noKey = new SafepayProvider({ env: "sandbox", secretKey: "sk", webhookSecret: SECRET, planId: "", fetchImpl: fake });
  assert.equal(noKey.supportsOrders, false, "needs the public key");
  const sp = new SafepayProvider({ env: "sandbox", secretKey: "sk", webhookSecret: SECRET, planId: "", publicKey: "pub_1", fetchImpl: fake });
  assert.equal(sp.supportsOrders, true);

  const order = "11111111-2222-4333-8444-555555555555";
  const s = await sp.createOrderCheckout({ orderId: order, amountMinor: 50000, returnUrl: "https://app.test/my-documents/d?paid_review=" + order, cancelUrl: "https://app.test/my-documents/d?paid_review_cancelled=1" });
  assert.equal(s.tracker, "track_abc");
  const session = calls.find((c) => c.url.endsWith("/order/payments/v3/"))!;
  assert.equal((session.init!.headers as Record<string, string>)["X-SFPY-MERCHANT-SECRET"], "sk");
  const body = JSON.parse(String(session.init!.body));
  assert.deepEqual({ k: body.merchant_api_key, a: body.amount, c: body.currency, m: body.mode, o: body.metadata.order_id, src: body.metadata.source },
    { k: "pub_1", a: 50000, c: "PKR", m: "payment", o: order, src: "hosted" });
  const u = new URL(s.redirectUrl);
  assert.equal(u.origin + u.pathname, "https://sandbox.api.getsafepay.com/embedded/");
  assert.equal(u.searchParams.get("tracker"), "track_abc");
  assert.equal(u.searchParams.get("tbt"), "tbt_123");
  assert.equal(u.searchParams.get("environment"), "sandbox");
  assert.equal(u.searchParams.get("order_id"), order);
  assert.match(u.searchParams.get("redirect_url")!, /paid_review=/);

  assert.equal(await sp.trackerPaid("track_abc"), true);
  assert.equal(await sp.trackerPaid("track_new"), false);
  assert.equal(await sp.trackerPaid("track_unknown"), null, "unknown when Safepay can't answer");

  // Documented payment.succeeded payload -> order.paid with our order id and the tracker
  const paid = JSON.stringify({ token: "evt_1", type: "payment.succeeded", data: { tracker: "track_abc", state: "TRACKER_ENDED", amount: 50000, currency: "PKR", metadata: { order_id: order, source: "hosted" } } });
  const e = await sp.verifyWebhook(paid, new Headers({ "X-SFPY-SIGNATURE": sign(paid) }));
  assert.equal(e?.type, "order.paid");
  assert.equal(e?.reference, order);
  assert.equal(e?.orderTracker, "track_abc");
  assert.equal(e?.amountMinor, 50000);
  assert.equal(await sp.verifyWebhook(paid, new Headers({ "X-SFPY-SIGNATURE": "00".repeat(64) })), null, "forged payment refused");

  // Subscription charges are unchanged
  const sub = JSON.stringify({ type: "subscription.payment.succeeded", data: { reference: order, plan_id: "plan_x", tracker: "track_s", amount: 120000 } });
  const se = await sp.verifyWebhook(sub, new Headers({ "X-SFPY-SIGNATURE": sign(sub) }));
  assert.equal(se?.type, "payment.succeeded");
  assert.equal(se?.orderTracker, undefined);
});
