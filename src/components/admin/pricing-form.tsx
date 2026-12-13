"use client";
import { useActionState, useState } from "react";
import { Copy, Check } from "lucide-react";
import { savePricingAction, type FormState } from "@/app/(portal)/admin/console-actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

export function PricingForm({ price, name, features, isActive, providerPlanId, provider }: {
  price: number; name: string; features: string[]; isActive: boolean; providerPlanId: string;
  /** Payment provider whose plan id is edited here ("safepay" | "whop"), or null when payments are off. */
  provider: { id: string; label: string } | null;
}) {
  const [state, action, saving] = useActionState<FormState, FormData>(savePricingAction, {});
  const [value, setValue] = useState(String(price));
  const changed = Number(value.replace(/[,\s]/g, "")) !== price;

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="price">Monthly price (PKR)</Label>
          <div className="flex items-center rounded-lg border border-line bg-white focus-within:ring-2 focus-within:ring-gold-500">
            <span className="ps-3 text-sm text-muted">PKR</span>
            <input id="price" name="price" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} required
              className="h-11 w-full bg-transparent px-2 text-lg font-semibold text-navy-900 outline-none" />
            <span className="whitespace-nowrap pe-3 text-sm text-muted">/ month</span>
          </div>
        </div>
        <div><Label htmlFor="name">Plan name</Label><Input id="name" name="name" defaultValue={name} required maxLength={60} /></div>
      </div>

      <div>
        <Label htmlFor="features">What&apos;s included (one per line, shown on the pricing card)</Label>
        <textarea id="features" name="features" rows={5} defaultValue={features.join("\n")}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm" placeholder={"Every published document\nEnglish and Urdu\nDOCX and PDF downloads"} />
      </div>

      {provider && (
        <div>
          <input type="hidden" name="provider" value={provider.id} />
          <Label htmlFor="provider_plan_id">{provider.label} plan ID for this price</Label>
          <Input id="provider_plan_id" name="provider_plan_id" defaultValue={providerPlanId} placeholder="plan_XXXXXXXXXXXX" className="font-mono" />
          <p className="mt-1 text-xs text-muted">{provider.label} charges whatever its plan says. When you change the price here, create a monthly plan at the same price in {provider.label} and paste its ID here.</p>
        </div>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_active" defaultChecked={isActive} className="size-4 accent-navy-900" />
        Accept new subscriptions
      </label>

      {changed && (
        <Alert tone="warning">
          New subscribers will pay the new price. People already subscribed keep paying what they signed up for.
          {provider && ` Remember to create a ${provider.label} plan at the new price and paste its ID above.`}
        </Alert>
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save pricing"}</Button>
    </form>
  );
}

export function CopyField({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-navy-50 px-2 py-1.5 text-xs">{value}</code>
        <Button type="button" size="sm" variant="outline" aria-label={`Copy ${label}`}
          onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* ignore */ } }}>
          {done ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}
