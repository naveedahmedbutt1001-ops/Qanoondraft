"use client";
import { useActionState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";
import type { SettingsState } from "@/app/(portal)/admin/paid-reviews/actions";

export function PaidReviewSettingsForm({ action, settings }: {
  action: (s: SettingsState, f: FormData) => Promise<SettingsState>;
  settings: { enabled: boolean; priceMinor: number; turnaroundHours: number; turnaroundText: string };
}) {
  const [state, run, pending] = useActionState<SettingsState, FormData>(action, {});
  return (
    <form action={run} className="space-y-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="size-4 accent-navy-900" />
        Offer “Review by our lawyer” on every document
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><Label htmlFor="pr-price">Price per document (PKR)</Label>
          <Input id="pr-price" name="price" type="number" min={1} step={1} defaultValue={settings.priceMinor / 100} required /></div>
        <div><Label htmlFor="pr-text">Turnaround shown to customers</Label>
          <Input id="pr-text" name="text" maxLength={40} defaultValue={settings.turnaroundText} required /></div>
        <div><Label htmlFor="pr-hours">Due within (hours)</Label>
          <Input id="pr-hours" name="hours" type="number" min={1} max={720} defaultValue={settings.turnaroundHours} required />
          <p className="mt-1 text-xs text-muted">Orders past this show as overdue.</p></div>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />}Save</Button>
    </form>
  );
}
