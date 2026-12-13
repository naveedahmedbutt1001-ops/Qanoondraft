import "server-only";
import { env } from "@/lib/env";
import { SafepayProvider } from "./safepay";
import { ManualTestProvider } from "./manual-test";
import { WhopProvider } from "./whop";
import type { PaymentProvider } from "./types";

let providers: Map<string, PaymentProvider> | undefined;

/** All configured providers, keyed by id (webhooks route by provider id). */
export function paymentProviders(): Map<string, PaymentProvider> {
  if (providers) return providers;
  const e = env();
  providers = new Map();
  if (e.WHOP_API_KEY) {
    providers.set("whop", new WhopProvider({
      env: e.WHOP_ENV, apiKey: e.WHOP_API_KEY, webhookSecret: e.WHOP_WEBHOOK_SECRET, planId: e.WHOP_PLAN_ID,
    }));
  }
  if (e.SAFEPAY_SECRET_KEY) {
    providers.set("safepay", new SafepayProvider({
      env: e.SAFEPAY_ENV, secretKey: e.SAFEPAY_SECRET_KEY, webhookSecret: e.SAFEPAY_WEBHOOK_SECRET, planId: e.SAFEPAY_PLAN_ID,
      publicKey: e.SAFEPAY_PUBLIC_KEY,
    }));
  }
  if (e.NODE_ENV !== "production") {
    // Local development only: signed with the cron secret, refused in production by env().
    providers.set("manual_test", new ManualTestProvider(e.CRON_SECRET, e.NEXT_PUBLIC_APP_URL));
  }
  return providers;
}

export function activeProvider(): PaymentProvider {
  const p = paymentProviders().get(env().PAYMENT_PROVIDER);
  if (!p) throw new Error(`Payment provider ${env().PAYMENT_PROVIDER} is not configured`);
  return p;
}
