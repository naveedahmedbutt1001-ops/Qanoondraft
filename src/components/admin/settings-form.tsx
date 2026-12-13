"use client";
import { useActionState } from "react";
import { saveSettingsAction, type FormState } from "@/app/(portal)/admin/console-actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

export function SettingsForm({ supportEmail, retentionDays, ratePerHour }: { supportEmail: string; retentionDays: number; ratePerHour: number }) {
  const [state, action, saving] = useActionState<FormState, FormData>(saveSettingsAction, {});
  return (
    <form action={action} className="space-y-6">
      <div>
        <Label htmlFor="support_email">Support email</Label>
        <Input id="support_email" name="support_email" type="email" defaultValue={supportEmail} required />
        <p className="mt-1 text-xs text-muted">Shown on the Contact and Help pages, and where customers are told to write for help.</p>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <Label htmlFor="draft_retention_days">Delete unfinished drafts after (days)</Label>
          <Input id="draft_retention_days" name="draft_retention_days" type="number" min={7} max={3650} defaultValue={retentionDays} required />
          <p className="mt-1 text-xs text-muted">Drafts nobody has touched for this long are removed by the nightly clean-up. Finished documents are never removed.</p>
        </div>
        <div>
          <Label htmlFor="generation_rate_per_hour">Documents a user can generate per hour</Label>
          <Input id="generation_rate_per_hour" name="generation_rate_per_hour" type="number" min={1} max={500} defaultValue={ratePerHour} required />
          <p className="mt-1 text-xs text-muted">Stops abuse. 20 is plenty for normal use.</p>
        </div>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.ok}</Alert>}
      <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>
    </form>
  );
}
