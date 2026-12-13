import { Check, Sparkles } from "lucide-react";
import { getAccount } from "@/lib/account";
import { Alert, Badge, Card, CardBody } from "@/components/ui/primitives";
import { CheckoutButton } from "@/components/portal/checkout-button";
import { ChoosePlanCheckout } from "@/components/portal/choose-plan-checkout";
import { supabaseServer } from "@/lib/supabase/server";
import { formatDate, cn } from "@/lib/utils";
import { getSiteSettings, priceLabel, type PublicPlanEntry } from "@/lib/settings";

export const metadata = { title: "Subscription" };

const DEFAULT_FEATURES = ["All published templates", "English and Urdu", "DOCX and PDF downloads", "Saved drafts and history", "Cancel any time"];

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ checkout?: string; need?: string; cancel?: string }> }) {
  const { checkout, need, cancel } = await searchParams;
  const [a, settings, cats] = await Promise.all([getAccount(), getSiteSettings(),
    (async () => (await (await supabaseServer()).from("document_categories").select("id,parent_id,name_en")).data ?? [])()]);
  const providerId = process.env.PAYMENT_PROVIDER ?? "none";
  const paymentsOn = providerId !== "none";
  const providerName = providerId === "whop" ? "Whop" : providerId === "safepay" ? "Safepay" : "our payment provider";

  const heldCodes = new Set(a.access.plans.filter((p) => p.status !== "canceled").map((p) => p.code));
  // The category the user tried to open, and its parents (a plan for "Property" covers "Property › Rent").
  const catRows = cats as { id: string; parent_id: string | null; name_en: string }[];
  const parent = new Map<string, string | null>(catRows.map((c) => [c.id, c.parent_id]));
  const needChain: string[] = [];
  for (let c: string | null | undefined = need; c && needChain.length < 10; c = parent.get(c)) needChain.push(c);
  // Plans that would unlock the document the user tried to open come first.
  const covers = (p: PublicPlanEntry) => !need || p.scope === "all" || p.categories.some((c) => needChain.includes(c.id));
  const owned = (id: string) => a.canUseCategory(id);
  const offer = settings.plans
    .filter((p) => p.scope === "choose"
      ? !a.access.all && p.categories.some((c) => !owned(c.id))
      : !heldCodes.has(p.code) && !(a.access.all && p.scope === "categories"))
    .sort((x, y) => Number(covers(y)) - Number(covers(x)));
  const needName = need ? catRows.find((c) => c.id === need)?.name_en : undefined;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Subscription</h1>

      {checkout === "returned" && (
        // The redirect proves nothing; we wait for the provider's signed webhook.
        <Alert tone="info">Thanks — we&apos;re confirming your payment with the payment provider. This usually takes under a minute; refresh this page shortly.</Alert>
      )}
      {checkout === "cancelled" && <Alert tone="warning">Checkout was cancelled. You have not been charged.</Alert>}
      {cancel === "ok" && <Alert tone="success">Cancelled. You keep access until the end of the paid period.</Alert>}
      {cancel === "failed" && <Alert tone="error">We couldn&apos;t cancel with the payment provider. Please try again, or contact {settings.support_email}.</Alert>}
      {need && !a.canUseCategory(need) && (
        <Alert tone="info">{needName ? <>Documents in <b>{needName}</b> need a plan that includes them.</> : "That document needs a plan that includes it."} Choose one below.</Alert>
      )}
      {!a.user.verified && <Alert tone="warning">Please verify your email address before subscribing.</Alert>}

      <Card><CardBody>
        <h2 className="font-semibold text-navy-900">Your plans</h2>
        {a.access.plans.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You don&apos;t have a plan yet. {a.entitlement === "expired" && "Your previous documents remain available in My Documents."}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {a.access.plans.map((p) => (
              <li key={p.subscription_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-navy-900">{p.name} {p.scope === "all" && <Badge tone="gold">All documents</Badge>}</p>
                  {p.scope === "choose" && !!p.chosen?.length && <p className="text-sm text-ink">Your category: <b>{p.chosen.map((c) => c.name_en).join(", ")}</b></p>}
                  <p className="text-xs text-muted">
                    {p.provider === "complimentary" ? "Granted by our team · " : ""}
                    {p.status === "canceled" ? `Cancelled — access until ${formatDate(p.current_period_end)}`
                      : p.status === "past_due" ? `Payment failed — access until ${formatDate(p.current_period_end)}`
                      : p.provider === "complimentary" ? `Access until ${formatDate(p.current_period_end)}` : `Renews ${formatDate(p.current_period_end)}`}
                  </p>
                </div>
                {p.status !== "canceled" && p.provider !== "complimentary" && (
                  <form action="/api/payments/cancel" method="post">
                    <input type="hidden" name="subscription" value={p.subscription_id} />
                    <button className="text-sm font-medium text-red-700 hover:underline">Cancel at end of period</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody></Card>

      {offer.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-navy-900">{a.access.plans.length ? "Add another plan" : "Choose a plan"}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {offer.map((p) => {
              const hit = need && covers(p) && !a.canUseCategory(need);
              return (
                <Card key={p.code} className={cn("flex flex-col", p.scope === "all" && "border-gold-500", hit && "ring-2 ring-gold-500")}>
                  <CardBody className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-gold-600">{p.name}</p>
                      {p.scope === "all" ? <Badge tone="gold">Everything</Badge> : hit ? <Badge tone="success">{p.scope === "choose" ? "Pick this category here" : "Includes this document"}</Badge> : null}
                    </div>
                    <p className="mt-1 font-serif text-3xl text-navy-900">{priceLabel(p)}<span className="font-sans text-sm text-muted"> / month</span></p>
                    {p.description && <p className="mt-1 text-sm text-muted">{p.description}</p>}
                    {p.scope === "choose" && (
                      <p className="mt-3 text-sm text-muted">
                        Pick {(p.choose_count ?? 1) === 1 ? "any one category" : `any ${p.choose_count} categories`} — {p.categories.map((c) => c.name_en).join(", ")}.
                      </p>
                    )}
                    {p.scope === "categories" && (
                      <p className="mt-3 text-sm"><span className="text-muted">Includes: </span>{p.categories.map((c) => c.name_en).join(", ")}</p>
                    )}
                    <ul className="mt-3 space-y-1.5 text-sm">
                      {(p.features.length ? p.features : p.scope === "all" ? DEFAULT_FEATURES : []).map((f) => (
                        <li key={f} className="flex gap-2"><Check className="size-4 shrink-0 text-emerald-600" />{f}</li>
                      ))}
                      {p.ai_drafts_per_month > 0 && (
                        <li className="flex gap-2"><Sparkles className="size-4 shrink-0 text-gold-600" />Up to {p.ai_drafts_per_month} AI drafts a month (where available)</li>
                      )}
                    </ul>
                    <div className="mt-auto">
                      {p.scope === "choose" ? (
                        <ChoosePlanCheckout plan={p.code} count={p.choose_count ?? 1} paymentsOn={paymentsOn}
                          options={p.categories.map((c) => ({ id: c.id, name_en: c.name_en, owned: owned(c.id) }))}
                          preselect={p.categories.find((c) => needChain.includes(c.id))?.id}
                          disabled={!a.user.verified || a.suspended} label={`Subscribe — ${priceLabel(p)}/month`} />
                      ) : paymentsOn
                        ? <CheckoutButton plan={p.code} variant={p.scope === "all" ? undefined : "outline"} disabled={!a.user.verified || a.suspended} label={`Subscribe — ${priceLabel(p)}/month`} />
                        : null}
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
          {paymentsOn ? (
            <p className="mt-3 text-xs text-muted">You&apos;ll be redirected to {providerName}&apos;s secure checkout. We never see or store your card details. Plans renew monthly until you cancel.</p>
          ) : (
            <Alert tone="info" className="mt-4">Online payment is launching soon. To get access now, email <a className="underline" href={`mailto:${settings.support_email}`}>{settings.support_email}</a>.</Alert>
          )}
        </section>
      )}
    </div>
  );
}
