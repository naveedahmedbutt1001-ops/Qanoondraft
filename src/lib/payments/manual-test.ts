import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutRequest, CheckoutSession, NormalizedEvent, PaymentProvider } from "./types";

/**
 * DEVELOPMENT-ONLY provider so the full flow (checkout -> signed webhook ->
 * activation) can be exercised before a Safepay sandbox account exists.
 * It still goes through signature verification and the same billing logic;
 * it is never registered in production.
 */
export class ManualTestProvider implements PaymentProvider {
  readonly id = "manual_test";
  readonly supportsRecurring = false;
  constructor(private secret: string, private appUrl: string) {}

  async createCheckout(req: CheckoutRequest): Promise<CheckoutSession> {
    const url = new URL("/dev/test-checkout", this.appUrl);
    url.searchParams.set("reference", req.reference);
    url.searchParams.set("amount", String(req.plan.amountMinor));
    return { redirectUrl: url.toString() };
  }

  sign(body: string) { return createHmac("sha256", this.secret).update(body).digest("hex"); }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedEvent | null> {
    const sig = headers.get("x-test-signature") ?? "";
    const expected = this.sign(rawBody);
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const p = JSON.parse(rawBody) as { type: "payment.succeeded" | "payment.failed"; reference: string; amount: number; txn: string };
    return {
      provider: this.id, eventId: createHash("sha256").update(rawBody).digest("hex"),
      type: p.type, rawType: p.type, reference: p.reference, transactionId: p.txn,
      amountMinor: p.amount, currency: "PKR", occurredAt: new Date(), sanitizedPayload: p,
    };
  }
}
