/**
 * Provider-neutral payment contracts. Adding a provider (JazzCash, Easypaisa,
 * an aggregator, a bank gateway) means implementing PaymentProvider and
 * registering it; billing logic and the database never change.
 */

export interface CheckoutRequest {
  /** Our pending subscription id, echoed back by the provider. */
  reference: string;
  user: { id: string; email: string; name: string };
  plan: { code: string; amountMinor: number; currency: "PKR"; intervalMonths: number };
  /** The provider's plan id configured in Admin → Pricing (falls back to the env value). */
  providerPlanId?: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface CheckoutSession {
  redirectUrl: string;
  /** Some providers return their own id at checkout time. */
  providerReference?: string;
}

export type NormalizedEventType =
  | "subscription.created"
  | "payment.succeeded"      // a billing period has been paid (first or renewal)
  | "payment.failed"
  | "subscription.past_due"
  | "subscription.canceled"  // no further renewals; paid period remains
  | "subscription.ended"     // provider has ended it
  | "order.paid"             // a one-off payment (e.g. a paid lawyer review) succeeded
  | "ignored";

export interface NormalizedEvent {
  provider: string;
  eventId: string;
  type: NormalizedEventType;
  rawType: string;
  reference?: string;
  providerSubscriptionId?: string;
  /** Provider plan the payment/membership belongs to, when reported. */
  providerPlanId?: string;
  transactionId?: string;
  amountMinor?: number;
  currency?: string;
  failureReason?: string;
  occurredAt: Date;
  /** One-off payments: the provider's payment session (Safepay tracker). */
  orderTracker?: string;
  /** Payload with card and personal fields removed, for storage. */
  sanitizedPayload: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly id: string;
  readonly supportsRecurring: boolean;
  createCheckout(req: CheckoutRequest): Promise<CheckoutSession>;
  /**
   * Verify authenticity (signature) of an inbound webhook and normalise it.
   * Returns null when the signature is invalid. Must use the RAW body.
   */
  verifyWebhook(rawBody: string, headers: Headers): Promise<NormalizedEvent | null>;
  /** Stop future renewals at the provider. */
  cancelSubscription?(providerSubscriptionId: string): Promise<void>;
}
