"use client";
import { useActionState, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";
import type { SettingsState } from "@/app/(portal)/admin/paid-reviews/actions";
import type { PaidReviewSettings } from "@/lib/paid-review";

const pkr = (minor: number) => `PKR ${new Intl.NumberFormat("en-PK").format(Math.round(minor / 100))}`;

/** Prices for each part of the service, switches for each option, and the wording customers see. */
export function PaidReviewSettingsForm({ action, settings }: {
  action: (s: SettingsState, f: FormData) => Promise<SettingsState>; settings: PaidReviewSettings;
}) {
  const [state, run, pending] = useActionState<SettingsState, FormData>(action, {});
  const [v, setV] = useState({
    review: settings.reviewMinor / 100, notary: settings.notary.minor / 100, gazetted: settings.gazetted.minor / 100, delivery: settings.delivery.minor / 100,
    notaryOn: settings.notary.enabled, gazettedOn: settings.gazetted.enabled, deliveryOn: settings.delivery.enabled,
    stamp: settings.stampIncludedMinor / 100,
  });
  const attestOn = v.notaryOn || v.gazettedOn;
  // A plain function (not a component) so the inputs keep focus while typing.
  const row = (id: string, label: string, k: "review" | "notary" | "gazetted" | "delivery" | "stamp", on?: "notaryOn" | "gazettedOn" | "deliveryOn") => (
    <div key={id} className="grid grid-cols-[1fr_9rem] items-center gap-3 rounded-lg border border-line px-3 py-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        {on ? <input type="checkbox" name={on} checked={v[on]} onChange={(e) => setV({ ...v, [on]: e.target.checked })} className="size-4 accent-navy-900" />
          : <span className="size-4" />}
        {label}
      </label>
      <div className="flex items-center gap-1 text-sm"><span className="text-muted">PKR</span>
        <Input id={id} name={k} type="number" min={0} step={1} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} required className="h-9" /></div>
    </div>
  );
  return (
    <form action={run} className="space-y-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="size-4 accent-navy-900" />
        Offer “Our lawyer + attestation” on every document
      </label>
      <div className="space-y-2">
        {row("pr-review", "Lawyer review (always included)", "review")}
        {row("pr-notary", "Notary public attestation", "notary", "notaryOn")}
        {row("pr-gazetted", "Gazetted officer attestation", "gazetted", "gazettedOn")}
        {row("pr-delivery", "Hard copy by post (Pakistan)", "delivery", "deliveryOn")}
        {row("pr-stamp", "Stamp paper included up to", "stamp")}
        <p className="text-xs text-muted">Documents needing a higher-value stamp paper (set per document in Categories &amp; documents) add the difference to the price.</p>
      </div>
      {attestOn && !v.deliveryOn && <Alert tone="warning">Attested documents are posted to the customer, so keep postal delivery switched on.</Alert>}
      <p className="text-sm text-muted">Full package (review + notary + post): <b className="text-ink">{pkr((v.review + (v.notaryOn ? v.notary : v.gazetted) + v.delivery) * 100)}</b> · review only: {pkr(v.review * 100)}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><Label htmlFor="pr-text">Review time shown to customers</Label>
          <Input id="pr-text" name="text" maxLength={40} defaultValue={settings.turnaroundText} required /></div>
        <div><Label htmlFor="pr-hours">Review due within (hours)</Label>
          <Input id="pr-hours" name="hours" type="number" min={1} max={720} defaultValue={settings.turnaroundHours} required />
          <p className="mt-1 text-xs text-muted">Orders past this show as overdue.</p></div>
        <div><Label htmlFor="pr-dtext">Delivery time shown to customers</Label>
          <Input id="pr-dtext" name="dtext" maxLength={40} defaultValue={settings.deliveryText} required /></div>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />}Save prices</Button>
    </form>
  );
}
