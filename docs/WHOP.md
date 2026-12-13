# Taking payments with Whop

QanoonDraft sells one monthly subscription. With Whop switched on, the **Subscribe** button sends the customer to Whop's secure checkout. Whop then tells the app by signed webhook that the customer has paid, and access starts automatically. Each month Whop charges the renewal and the app extends access the same way. Nobody gets access from the redirect alone: only a webhook whose signature checks out does.

## 1. In Whop (about 10 minutes)

1. **Create the product.** Go to whop.com/dashboard, then **Products → Create product**. Name it, e.g. "QanoonDraft subscription".
2. **Create a plan** on that product:
   - **Recurring**, billed **monthly**.
   - **Currency PKR, price 1,200**, or whatever you set in Admin → Pricing.
   - Copy the plan's ID. It starts with `plan_`.

   > If you price the Whop plan in USD instead, it still works: the app checks the plan ID rather than the amount. Keep the two prices consistent for your customers.
3. **API key.** In **Developer**, create an API key. It is shown once; keep it secret.
4. **Webhook.** In **Developer → Webhooks → Create webhook**:
   - **URL:** `https://YOUR-DOMAIN/api/webhooks/whop`. Admin → Pricing & payments shows it with a copy button.
   - **Events:** `payment.succeeded`, `payment.failed`, `membership.activated`, `membership.updated`, and `membership.deactivated` if it's listed.
   - Copy the **secret**, which starts with `ws_`.

To test without real money, do the steps above at **sandbox.whop.com** and set `WHOP_ENV=sandbox`. Sandbox and live have separate keys, plans and webhooks; never mix them.

## 2. In your hosting environment variables

```
PAYMENT_PROVIDER=whop
WHOP_ENV=production          # or sandbox while testing
WHOP_API_KEY=...             # from step 3
WHOP_WEBHOOK_SECRET=ws_...   # from step 4
WHOP_PLAN_ID=plan_...        # from step 2 (can also be set in Admin → Pricing)
```

Restart the app. Then check **Admin → Pricing & payments**: every Whop row should say **set**.

Never paste keys into chat, email or the admin panel. They belong only in the hosting environment variables (or `.env.local` on your own computer).

## 3. Test it once, end to end

1. Sign up as a normal user (a different email from your admin) and verify the email.
2. Go to **Subscription → Subscribe now**, pay on Whop (use a sandbox card if you're in sandbox mode), and return to the site.
3. Within about a minute the subscription page shows **Active**, and the payment appears in **Admin → Pricing & payments**.
4. Cancel it from the Subscription page. Access continues to the end of the month, and Whop stops the renewal.

If access doesn't start, look at **Admin → Pricing & payments → Payment notifications that need a look**, and at Whop's webhook delivery log. The usual causes are a wrong webhook secret, a wrong URL, or a payment for a different plan.

## Changing the price later

1. In Whop, create a new plan at the new price. Copy its `plan_` ID.
2. In **Admin → Pricing**, enter the new price and paste the new plan ID, then click **Save**.

New subscribers pay the new price. Existing subscribers keep the price they signed up at: Whop keeps renewing their original plan, and the app remembers what each subscriber agreed to pay.

## How it's protected

- **Webhook signatures:** every webhook is verified with HMAC-SHA256 under the Standard Webhooks scheme. Messages more than 5 minutes old are refused, and replays are ignored, keyed on `webhook-id`.
- **Plan check:** a payment is only accepted for the plan the customer chose at checkout. Buying any other Whop product never unlocks the app.
- **Amount check:** for PKR plans, the amount (before tax) must match the subscriber's agreed price.
- **Card details:** Whop handles all card data. The app stores webhook payloads with card, email and name fields removed.
