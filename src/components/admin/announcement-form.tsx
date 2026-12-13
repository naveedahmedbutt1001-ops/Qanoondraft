"use client";
import { useActionState, useState, useTransition } from "react";
import { clearAnnouncementAction, saveAnnouncementAction, type FormState } from "@/app/(portal)/admin/console-actions";
import { AnnouncementBar } from "@/components/site/announcement-bar";
import type { Announcement, AnnouncementTone } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const TONES: { value: AnnouncementTone; label: string; swatch: string }[] = [
  { value: "info", label: "Information", swatch: "bg-navy-900" },
  { value: "success", label: "Good news", swatch: "bg-emerald-700" },
  { value: "warning", label: "Heads-up", swatch: "bg-amber-200 border border-amber-400" },
  { value: "urgent", label: "Urgent", swatch: "bg-red-700" },
];

/** ISO → value for <input type="datetime-local"> in Pakistan time. */
const toLocal = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 16) : "");

export function AnnouncementForm({ current }: { current: Announcement | null }) {
  const [state, action, saving] = useActionState<FormState, FormData>(saveAnnouncementAction, {});
  const [cleared, setCleared] = useState<FormState>({});
  const [clearing, startClear] = useTransition();
  const [a, setA] = useState<Announcement>(current ?? {
    enabled: true, text_en: "", text_ur: "", tone: "info", audience: "everyone", dismissible: true,
  });
  const set = <K extends keyof Announcement>(k: K, v: Announcement[K]) => setA((x) => ({ ...x, [k]: v }));
  const msg = cleared.ok || cleared.error ? cleared : state;

  return (
    <div className="space-y-6">
      <Card><CardBody className="space-y-3">
        <p className="text-sm font-medium text-navy-900">Preview</p>
        <div className="overflow-hidden rounded-lg border border-line">
          {a.text_en.trim() ? <AnnouncementBar a={{ ...a, text_en: a.text_en.trim() }} preview /> : <p className="px-4 py-3 text-center text-sm text-muted">Start typing to see the bar.</p>}
          <div className="h-10 bg-paper" aria-hidden />
        </div>
        {!a.enabled && <p className="text-xs text-amber-800">Switched off — visitors won&apos;t see it until you turn it on.</p>}
      </CardBody></Card>

      <Card><CardBody>
        <form action={action} className="space-y-5">
          <label className="flex items-center gap-3 rounded-lg bg-navy-50 px-4 py-3">
            <input type="checkbox" name="enabled" checked={a.enabled} onChange={(e) => set("enabled", e.target.checked)} className="size-5 accent-navy-900" />
            <span><span className="font-medium text-navy-900">Show the announcement bar</span><span className="block text-xs text-muted">Untick to hide it without losing the text.</span></span>
          </label>

          <div>
            <Label htmlFor="text_en">Message (English)</Label>
            <Input id="text_en" name="text_en" value={a.text_en} maxLength={300} required onChange={(e) => set("text_en", e.target.value)} placeholder="e.g. New: 20 court applications added this week!" />
            <p className="mt-1 text-xs text-muted">{a.text_en.length}/300 characters</p>
          </div>
          <div>
            <Label htmlFor="text_ur">Message (Urdu, optional)</Label>
            <Input id="text_ur" name="text_ur" value={a.text_ur ?? ""} maxLength={300} dir="rtl" lang="ur" className="font-urdu" onChange={(e) => set("text_ur", e.target.value)} />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Colour</legend>
            <div className="grid gap-2 sm:grid-cols-4">
              {TONES.map((t) => (
                <label key={t.value} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", a.tone === t.value ? "border-navy-900 ring-1 ring-navy-900" : "border-line")}>
                  <input type="radio" name="tone" value={t.value} checked={a.tone === t.value} onChange={() => set("tone", t.value)} className="sr-only" />
                  <span className={cn("size-4 rounded-full", t.swatch)} aria-hidden />{t.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="link_url">Button link (optional)</Label>
              <Input id="link_url" name="link_url" value={a.link_url ?? ""} onChange={(e) => set("link_url", e.target.value)} placeholder="/documents or https://…" /></div>
            <div><Label htmlFor="link_label">Button text</Label>
              <Input id="link_label" name="link_label" value={a.link_label ?? ""} maxLength={40} onChange={(e) => set("link_label", e.target.value)} placeholder="Learn more" /></div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div><Label htmlFor="audience">Show it on</Label>
              <select id="audience" name="audience" value={a.audience} onChange={(e) => set("audience", e.target.value as Announcement["audience"])} className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">
                <option value="everyone">The whole website</option>
                <option value="visitors">Public pages only</option>
                <option value="signed_in">Signed-in area only</option>
              </select></div>
            <div><Label htmlFor="starts_at">Start (Pakistan time, optional)</Label>
              <Input id="starts_at" name="starts_at" type="datetime-local" defaultValue={toLocal(current?.starts_at)} /></div>
            <div><Label htmlFor="ends_at">End (optional)</Label>
              <Input id="ends_at" name="ends_at" type="datetime-local" defaultValue={toLocal(current?.ends_at)} /></div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="dismissible" checked={a.dismissible !== false} onChange={(e) => set("dismissible", e.target.checked)} className="size-4 accent-navy-900" />
            Let visitors close it (it comes back when you change the message)
          </label>

          {msg.error && <Alert tone="error">{msg.error}</Alert>}
          {msg.ok && <Alert tone="success">{msg.ok}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save announcement"}</Button>
            {current && (
              <Button type="button" variant="outline" className="text-red-700" disabled={clearing}
                onClick={() => startClear(async () => { setCleared(await clearAnnouncementAction()); setA({ enabled: true, text_en: "", tone: "info", audience: "everyone", dismissible: true }); })}>
                Delete announcement
              </Button>
            )}
          </div>
        </form>
      </CardBody></Card>
    </div>
  );
}
