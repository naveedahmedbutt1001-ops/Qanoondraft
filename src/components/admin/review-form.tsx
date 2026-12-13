"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody, Label } from "@/components/ui/primitives";
import type { Lang } from "@/lib/engine";

type Decision = "approved" | "changes_requested" | "rejected";

export function ReviewForm({ versionId, languages, disabled, record }: {
  versionId: string; languages: Lang[]; disabled: boolean;
  record: (id: string, d: Decision, l: Lang[], notes: string) => Promise<{ ok?: true; error?: string }>;
}) {
  const router = useRouter();
  const [reviewed, setReviewed] = useState<Lang[]>([]);
  const [notes, setNotes] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const allLangs = languages.every((l) => reviewed.includes(l));

  const submit = async (d: Decision) => {
    setBusy(true); setErr(null);
    const r = await record(versionId, d, reviewed, notes);
    setBusy(false);
    if (r.error) setErr(r.error); else router.push("/admin/review");
  };

  return (
    <Card className="h-fit lg:sticky lg:top-6"><CardBody className="space-y-4">
      <h2 className="font-semibold text-navy-900">Your decision</h2>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">I have reviewed the</legend>
        {languages.map((l) => (
          <label key={l} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={reviewed.includes(l)}
            onChange={(e) => setReviewed((r) => (e.target.checked ? [...r, l] : r.filter((x) => x !== l)))} />{l === "en" ? "English text" : "Urdu text (legal meaning matches English)"}</label>
        ))}
      </fieldset>
      <div>
        <Label htmlFor="notes">Notes {`(required when requesting changes)`}</Label>
        <textarea id="notes" rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-line p-3 text-sm"
          placeholder="Statutory basis verified, provincial variations, required corrections…" />
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {!confirm ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="gold" disabled={disabled || !allLangs || busy} onClick={() => setConfirm(true)}>Approve</Button>
          <Button variant="outline" disabled={busy || reviewed.length === 0} onClick={() => submit("changes_requested")}>Request changes</Button>
          <Button variant="ghost" disabled={busy || reviewed.length === 0} className="text-red-700" onClick={() => submit("rejected")}>Reject</Button>
        </div>
      ) : (
        <Alert tone="warning">
          <p className="mb-3">Approving records your name and credentials against this version. Once approved the text is locked. Continue?</p>
          <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => submit("approved")}>Yes, approve</Button><Button size="sm" variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div>
        </Alert>
      )}
      {!allLangs && <p className="text-xs text-muted">Approval requires reviewing every language this version offers.</p>}
    </CardBody></Card>
  );
}
