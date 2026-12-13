import { NextResponse, type NextRequest } from "next/server";
import { paymentProviders } from "@/lib/payments/registry";
import { applyVerifiedEvent } from "@/lib/payments/service";
import { applyOrderPayment } from "@/lib/paid-review";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment webhooks: the ONLY path that can activate or extend a subscription.
 *   1. read the raw body (signatures are computed over exact bytes)
 *   2. verify the provider signature; reject otherwise
 *   3. apply through the idempotent billing service
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider: providerId } = await ctx.params;
  const provider = paymentProviders().get(providerId);
  if (!provider) return NextResponse.json({ error: "unknown provider" }, { status: 404 });

  const raw = await req.text();
  if (raw.length > 256 * 1024) return NextResponse.json({ error: "payload too large" }, { status: 413 });

  let event;
  try {
    event = await provider.verifyWebhook(raw, req.headers);
  } catch (e) {
    logger.warn("webhook.malformed", { provider: providerId, error: String(e) });
    return NextResponse.json({ error: "malformed" }, { status: 400 });
  }
  if (!event) {
    logger.warn("webhook.bad_signature", { provider: providerId });
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  try {
    // One-off payments (paid lawyer review) are orders, not subscriptions.
    const result = event.type === "order.paid" ? await applyOrderPayment(event) : await applyVerifiedEvent(event);
    return NextResponse.json({ received: true, result });
  } catch (e) {
    // 500 so the provider retries later; idempotency makes retries safe.
    logger.error("webhook.apply_failed", { provider: providerId, type: event.rawType, error: String(e) });
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
