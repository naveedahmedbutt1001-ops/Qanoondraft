# Taking subscription payments with Safepay

With Safepay switched on, the **Subscribe** button sends the customer to Safepay's secure checkout. There they save a card and approve the monthly charge. Safepay then tells the app, by signed webhook, that the payment succeeded, and access starts. Each month Safepay charges the card again, and access is extended the same way.

Returning from the checkout page grants nothing by itself. Access only starts when a webhook arrives and its signature checks out.

## 1. In the Safepay merchant dashboard

Do everything first in **Sandbox** (no real money), then repeat in **Live**. Sandbox and Live have separate keys, plans and webhook secrets.

1. **Create the plan.** Go to **Subscriptions → Plans → Create plan**:
   - **Type:** recurring
   - **Interval:** monthly, every 1 month
   - **Billing cycles:** 0 (until cancelled)
   - **Amount:** 1,200 PKR, or the price you set in Admin → Pricing
   - **Active:** on

   Copy the plan ID. It starts with `plan_`.
2. **Copy the secret key.** In **Developers → API**, copy the **Secret key**. It stays on the server only.
3. **Add the webhook.** In **Developers → Endpoints (Webhooks)**:
   - Add `https://YOUR-DOMAIN/api/webhooks/safepay`. Admin → Pricing & payments shows this address with a copy button.
   - Subscribe to `subscription.created`, `subscription.payment.succeeded`, `subscription.payment.failed`, `subscription.unpaid`, `subscription.canceled` and `subscription.ended`.
   - Click **View shared secret** and copy it.

## 2. Environment variables

Put these in Hostinger → Node.js app → Environment variables, or in `.env.local` on your own computer:

```
PAYMENT_PROVIDER=safepay
SAFEPAY_ENV=sandbox              # change to production when going live
SAFEPAY_SECRET_KEY=...           # from step 2
SAFEPAY_WEBHOOK_SECRET=...       # from step 3
SAFEPAY_PLAN_ID=plan_...         # from step 1 (or paste it in Admin → Pricing)
```

Restart or redeploy the app. In **Admin → Pricing & payments**, every Safepay row should say **set**.

## 3. One test in sandbox (important)

1. Sign up as an ordinary user and verify the email.
2. Go to **Subscription → Subscribe now**. Pay with one of Safepay's sandbox test cards (they're listed in the Safepay sandbox dashboard).
3. Within a minute, the Subscription page should show **Active**, and the payment should appear in Admin → Pricing & payments.

If the page stays "Confirming payment", look at **Admin → Pricing & payments → Payment notifications that need a look**. Each entry gives the reason:

| Reason | What it means | What to do |
|---|---|---|
| Nothing arrived at all | The webhook URL or secret is wrong | Check the URL and the shared secret from step 3 |
| "no matching subscription" | Safepay didn't send our reference back | Send me that entry. The app then needs to match payments by Safepay's subscription ID instead |
| "plan … is not the plan bought" | The payment was made on a different Safepay plan | Make sure the plan ID in Admin → Pricing is the plan you created |

## 4. Going live

Repeat step 1 in the **Live** dashboard: create the plan, copy the secret key, add the webhook and copy its secret. Then:

- set `SAFEPAY_ENV=production`;
- put the live keys in the environment variables;
- paste the live plan ID in Admin → Pricing;
- redeploy.

## Changing the price

1. In Safepay, create a new plan at the new price.
2. In Admin → Pricing, enter the new price, paste the new plan ID, and click **Save**.

New subscribers pay the new price. Existing subscribers stay on the plan and price they signed up with.

## Cancelling

When a user clicks **Cancel subscription**, the app asks Safepay to stop the renewals, and access continues to the end of the paid month. Safepay doesn't publicly document its cancel endpoint, so check this once in sandbox. If the cancel shows an error, cancel the subscription in the Safepay dashboard; the app updates itself when Safepay's `subscription.canceled` webhook arrives.

## Safety built in

- **Signatures:** every webhook is checked with HMAC-SHA512 (header `X-SFPY-SIGNATURE`) before anything is read. Repeated deliveries are ignored.
- **Plan check:** only the plan chosen at checkout can grant or extend access.
- **Card data:** card details never touch this app. Webhook payloads are stored with card, email and name fields removed.
