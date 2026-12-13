/**
 * Whop adapter: Standard Webhooks verification, payload normalisation (both
 * legacy and current API shapes), plan guard, checkout and cancel requests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { WhopProvider } from "../src/lib/payments/whop";
import { decide, type SubscriptionState } from "../src/lib/payments/billing";

const SECRET = "ws_test_only_secret";
const NOW = Date.UTC(2026, 10, 27, 10, 0, 0);
const REF = "11111111-1111-1111-1111-111111111111";
const whop = (fetchImpl?: typeof fetch) =>
  new WhopProvider({ env: "sandbox", apiKey: "apik_test", webhookSecret: SECRET, planId: "plan_ours", now: () => NOW, fetchImpl });

function signed(body: string, opts: { id?: string; ts?: number; secret?: string } = {}) {
  const id = opts.id ?? "msg_1";
  const ts = String(opts.ts ?? Math.floor(NOW / 1000));
  const sig = createHmac("sha256", opts.secret ?? SECRET).update(`${id}.${ts}.${body}`).digest("base64");
  return new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}`, "content-type": "application/json" });
}

const currentPayment = (over: Record<string, unknown> = {}) => JSON.stringify({
  id: "msg_1", type: "payment.succeeded", api_version: "v1", timestamp: "2026-11-27T10:00:00Z",
  data: {
    id: "pay_1", status: "paid", substatus: "succeeded", billing_reason: "subscription_create",
    membership_id: "mem_1", variant_id: "plan_ours", currency: "pkr",
    subtotal: { amount: "1200.00", currency: "pkr", decimals: 2 }, total: { amount: "1200.00", currency: "pkr", decimals: 2 },
    customer_email: "buyer@example.com", metadata: { subscription_ref: REF, user_id: "u1" },
    payment_method: { card: { last4: "4242", brand: "visa" } }, ...over,
  },
});

test("Whop: valid Standard Webhooks signature accepted, current payload normalised", async () => {
  const body = currentPayment();
  const e = await whop().verifyWebhook(body, signed(body));
  assert.ok(e);
  assert.equal(e.type, "payment.succeeded");
  assert.equal(e.eventId, "msg_1");
  assert.equal(e.reference, REF);
  assert.equal(e.providerSubscriptionId, "mem_1");
  assert.equal(e.transactionId, "pay_1");
  assert.equal(e.amountMinor, 120000);
  assert.equal(e.currency, "PKR");
  const stored = JSON.stringify(e.sanitizedPayload);
  assert.ok(!stored.includes("4242") && !stored.includes("buyer@example.com"), "card and email stripped");
  assert.ok(stored.includes("mem_1"), "membership id kept");
});

test("Whop: legacy payload shape (nested membership/plan, numeric totals)", async () => {
  const body = JSON.stringify({ type: "payment.succeeded", data: {
    id: "pay_2", membership: { id: "mem_2" }, plan: { id: "plan_ours" }, currency: "pkr", subtotal: 1200, total: 1200,
    metadata: { subscription_ref: REF } } });
  const e = await whop().verifyWebhook(body, signed(body, { id: "msg_2" }));
  assert.ok(e);
  assert.equal(e.providerSubscriptionId, "mem_2");
  assert.equal(e.amountMinor, 120000);
});

test("Whop: forged, tampered, stale and wrong-secret webhooks are rejected", async () => {
  const body = currentPayment();
  assert.equal(await whop().verifyWebhook(body, new Headers()), null, "no headers");
  assert.equal(await whop().verifyWebhook(body.replace(REF, "22222222-2222-2222-2222-222222222222"), signed(body)), null, "tampered body");
  assert.equal(await whop().verifyWebhook(body, signed(body, { ts: Math.floor(NOW / 1000) - 600 })), null, "10 minutes old");
  assert.equal(await whop().verifyWebhook(body, signed(body, { secret: "ws_other" })), null, "wrong secret");
  const h = signed(body); h.set("webhook-id", "msg_other");
  assert.equal(await whop().verifyWebhook(body, h), null, "id is part of the signed content");
});

test("Whop: a different Whop product never grants access; agreed price survives a price change", async () => {
  const pending: SubscriptionState = { id: REF, userId: "u1", status: "pending", providerSubscriptionId: null, currentPeriodStart: null,
    currentPeriodEnd: null, cancelAtPeriodEnd: false, providerPlanId: "plan_ours", agreedPriceMinor: 120000 };
  const other = currentPayment({ variant_id: "plan_someone_else" });
  const e = await whop().verifyWebhook(other, signed(other));
  assert.equal(e?.providerPlanId, "plan_someone_else");
  assert.equal(decide(pending, e!, { amountMinor: 120000, currency: "PKR", intervalMonths: 1 }, new Date(NOW)).kind, "reject");

  // Admin raised the price to PKR 1,500; this subscriber still renews at 1,200.
  const ok = currentPayment();
  const e2 = await whop().verifyWebhook(ok, signed(ok));
  assert.equal(decide(pending, e2!, { amountMinor: 150000, currency: "PKR", intervalMonths: 1 }, new Date(NOW)).kind, "update");
});

test("Whop: discounted/wrong PKR amount is rejected by billing; USD plan relies on plan guard", async () => {
  const pending: SubscriptionState = { id: REF, userId: "u1", status: "pending", providerSubscriptionId: null, currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false };
  const plan = { amountMinor: 120000, currency: "PKR", intervalMonths: 1 };
  const cheap = currentPayment({ subtotal: { amount: "100.00", currency: "pkr" }, total: { amount: "100.00", currency: "pkr" } });
  const e1 = await whop().verifyWebhook(cheap, signed(cheap));
  assert.equal(decide(pending, e1!, plan, new Date(NOW)).kind, "reject");

  const usd = currentPayment({ currency: "usd", subtotal: { amount: "4.30", currency: "usd" }, total: { amount: "4.30", currency: "usd" } });
  const e2 = await whop().verifyWebhook(usd, signed(usd));
  assert.equal(e2?.amountMinor, undefined);
  const d = decide(pending, e2!, plan, new Date(NOW));
  assert.equal(d.kind, "update");
  if (d.kind === "update") assert.equal(d.next.status, "active");
});

test("Whop: membership events map to cancel / end / past due", async () => {
  const m = (data: Record<string, unknown>, id: string) => {
    const body = JSON.stringify({ type: "membership.updated", data: { id: "mem_1", variant_id: "plan_ours", metadata: { subscription_ref: REF }, ...data } });
    return whop().verifyWebhook(body, signed(body, { id }));
  };
  assert.equal((await m({ status: "active", cancel_at_period_end: true }, "a"))?.type, "subscription.canceled");
  assert.equal((await m({ status: "canceled" }, "b"))?.type, "subscription.ended");
  assert.equal((await m({ status: "expired" }, "c"))?.type, "subscription.ended");
  assert.equal((await m({ status: "past_due" }, "d"))?.type, "subscription.past_due");
  assert.equal((await m({ status: "active", cancel_at_period_end: false }, "e"))?.type, "ignored");
  const act = JSON.stringify({ type: "membership.activated", data: { id: "mem_1", variant_id: "plan_ours", metadata: { subscription_ref: REF } } });
  const e = await whop().verifyWebhook(act, signed(act, { id: "f" }));
  assert.equal(e?.type, "subscription.created");
  assert.equal(e?.providerSubscriptionId, "mem_1");
});

test("Whop: checkout sends plan + our reference; cancel stops renewal at period end", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/checkout_configurations")) return new Response(JSON.stringify({ id: "ch_1", purchase_url: "/checkout/ch_1/" }), { status: 200 });
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  const p = whop(fake);
  const s = await p.createCheckout({ reference: REF, user: { id: "u1", email: "a@b.c", name: "A" },
    plan: { code: "monthly", amountMinor: 120000, currency: "PKR", intervalMonths: 1 },
    returnUrl: "https://app.example/subscription?checkout=returned", cancelUrl: "https://app.example/subscription?checkout=cancelled" });
  assert.equal(s.redirectUrl, "https://whop.com/checkout/ch_1/");
  assert.equal(calls[0].url, "https://sandbox-api.whop.com/api/v1/checkout_configurations");
  const sent = JSON.parse(String(calls[0].init.body));
  assert.equal(sent.plan_id, "plan_ours");
  const s2 = await p.createCheckout({ reference: REF, user: { id: "u1", email: "a@b.c", name: "A" },
    plan: { code: "monthly", amountMinor: 150000, currency: "PKR", intervalMonths: 1 }, providerPlanId: "plan_new_price",
    returnUrl: "https://app.example/r", cancelUrl: "https://app.example/c" });
  assert.ok(s2.redirectUrl);
  assert.equal(JSON.parse(String(calls[1].init.body)).plan_id, "plan_new_price", "plan id from Admin → Pricing wins");
  calls.splice(1, 1);
  assert.equal(sent.metadata.subscription_ref, REF);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer apik_test");

  await p.cancelSubscription("mem_1");
  assert.equal(calls[1].url, "https://sandbox-api.whop.com/api/v1/memberships/mem_1/cancel");
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { cancel_at_period_end: true });
});
