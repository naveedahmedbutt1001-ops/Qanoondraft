"use client";
import { useActionState, useState, useTransition } from "react";
import { CheckCircle2, KeyRound, Loader2, Pencil, Plus, PlugZap, Sparkles, Star, Trash2, XCircle } from "lucide-react";
import {
  defaultConnectionAction, deleteConnectionAction, generateTemplateAction, saveConnectionAction, setCategoryAiAction, testConnectionAction,
  type AiFormState,
} from "@/app/(portal)/admin/ai/actions";
import { KIND_LABEL, MODEL_EXAMPLES, type AiKind } from "@/lib/ai/client";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { DocumentPicker, Step, type Doc } from "./upload-template-form";
import { cn } from "@/lib/utils";

export type ConnView = { id: string; label: string; kind: AiKind; base_url: string | null; model: string; key_hint: string | null;
  is_default: boolean; is_active: boolean; last_test_at: string | null; last_test_ok: boolean | null };

const KEY_HELP: Record<AiKind, string> = {
  openai: "platform.openai.com → API keys",
  anthropic: "console.anthropic.com → API keys",
  gemini: "aistudio.google.com → Get API key",
  openai_compatible: "your provider's dashboard (OpenRouter, DeepSeek, Groq, Mistral …)",
};

export function Connections({ items, canEdit }: { items: ConnView[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<string | null>(items.length ? null : "new");
  return (
    <div className="space-y-3">
      {items.map((c) => (
        <Card key={c.id} className={cn(!c.is_active && "opacity-70")}><CardBody>
          {editing === c.id ? <ConnectionForm conn={c} onDone={() => setEditing(null)} /> : (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                  {c.label}{c.is_default && <Badge tone="gold"><Star className="size-3" />Default</Badge>}{!c.is_active && <Badge>Off</Badge>}
                </p>
                <p className="text-sm text-muted">{KIND_LABEL[c.kind]} · <code>{c.model}</code>{c.base_url ? ` · ${c.base_url}` : ""}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted"><KeyRound className="size-3.5" />Key ••••{c.key_hint}
                  {c.last_test_at && <span className={cn("ms-2 flex items-center gap-1", c.last_test_ok ? "text-emerald-700" : "text-red-700")}>
                    {c.last_test_ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}{c.last_test_ok ? "Working" : "Last test failed"}</span>}
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <TestButton id={c.id} />
                  {!c.is_default && <form action={defaultConnectionAction}><input type="hidden" name="id" value={c.id} /><Button size="sm" variant="outline"><Star />Make default</Button></form>}
                  <Button size="sm" variant="outline" onClick={() => setEditing(c.id)}><Pencil />Edit</Button>
                  <form action={deleteConnectionAction}><input type="hidden" name="id" value={c.id} />
                    <Button size="sm" variant="outline" className="text-red-700" aria-label={`Delete ${c.label}`}><Trash2 /></Button></form>
                </div>
              )}
            </div>
          )}
        </CardBody></Card>
      ))}
      {canEdit && (editing === "new"
        ? <Card className="border-gold-500"><CardBody><h3 className="mb-4 font-semibold text-navy-900">Add an AI connection</h3><ConnectionForm onDone={() => setEditing(null)} /></CardBody></Card>
        : <Button variant="outline" onClick={() => setEditing("new")}><Plus />Add an AI connection</Button>)}
    </div>
  );
}

function TestButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <Button size="sm" disabled={pending} onClick={() => start(async () => setR(await testConnectionAction(id)))}>
        {pending ? <Loader2 className="animate-spin" /> : <PlugZap />}Test
      </Button>
      {r && <span role="status" className={cn("max-w-64 text-end text-xs", r.ok ? "text-emerald-700" : "text-red-700")}>{r.message}</span>}
    </span>
  );
}

function ConnectionForm({ conn, onDone }: { conn?: ConnView; onDone: () => void }) {
  const [state, action, saving] = useActionState<AiFormState, FormData>(async (s, f) => {
    const r = await saveConnectionAction(s, f);
    if (r.ok) onDone();
    return r;
  }, {});
  const [kind, setKind] = useState<AiKind>(conn?.kind ?? "anthropic");
  return (
    <form action={action} className="space-y-4">
      {conn && <input type="hidden" name="id" value={conn.id} />}
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Provider</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(KIND_LABEL) as AiKind[]).map((k) => (
            <label key={k} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm", kind === k ? "border-navy-900 ring-1 ring-navy-900" : "border-line")}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />{KIND_LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor="label">Name</Label><Input key={conn ? conn.id : kind} id="label" name="label" defaultValue={conn?.label ?? KIND_LABEL[kind]} required maxLength={60} /></div>
        <div><Label htmlFor="model">Model</Label><Input id="model" name="model" defaultValue={conn?.model} required placeholder={MODEL_EXAMPLES[kind]} className="font-mono" />
          <p className="mt-1 text-xs text-muted">The exact model ID from your provider, e.g. <code>{MODEL_EXAMPLES[kind]}</code>.</p></div>
      </div>
      {kind === "openai_compatible" && (
        <div><Label htmlFor="base_url">Base URL</Label><Input id="base_url" name="base_url" defaultValue={conn?.base_url ?? ""} placeholder="https://openrouter.ai/api/v1" dir="ltr" /></div>
      )}
      <div>
        <Label htmlFor="api_key">API key</Label>
        <Input id="api_key" name="api_key" type="password" autoComplete="off" dir="ltr" required={!conn}
          placeholder={conn ? `••••${conn.key_hint} — leave empty to keep` : "Paste the key"} />
        <p className="mt-1 text-xs text-muted">Get it from {KEY_HELP[kind]}. It&apos;s stored encrypted and never shown again; only the last 4 characters are displayed.</p>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={conn?.is_active ?? true} className="size-4 accent-navy-900" />Switched on</label>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save connection"}</Button>
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

export function CategoryAiToggles({ categories, canEdit }: { categories: { id: string; name_en: string; ai_user_drafting: boolean }[]; canEdit: boolean }) {
  const [on, setOn] = useState(Object.fromEntries(categories.map((c) => [c.id, c.ai_user_drafting])));
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y divide-line">
      {categories.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span>{c.name_en}</span>
          <label className="flex items-center gap-2">
            <span className={cn("text-xs", on[c.id] ? "text-emerald-700" : "text-muted")}>{on[c.id] ? "Subscribers can draft with AI" : "Off"}</span>
            <input type="checkbox" role="switch" checked={on[c.id]} disabled={!canEdit || pending} aria-label={`AI drafting for ${c.name_en}`}
              onChange={(e) => { const v = e.target.checked; setOn((x) => ({ ...x, [c.id]: v })); start(async () => { const r = await setCategoryAiAction(c.id, v); if (!r.ok) setOn((x) => ({ ...x, [c.id]: !v })); }); }}
              className="size-5 accent-emerald-700" />
          </label>
        </li>
      ))}
    </ul>
  );
}

export function AiTemplateForm({ docs, categories, preselect, ready }: { docs: Doc[]; categories: { id: string; name_en: string }[]; preselect?: string; ready: boolean }) {
  const [state, action, pending] = useActionState<AiFormState, FormData>(generateTemplateAction, {});
  return (
    <form action={action} className="space-y-8">
      <DocumentPicker docs={docs} categories={categories} preselect={preselect} />
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900"><Step n={2} />Describe the document</h2>
        <textarea name="instructions" rows={8} required minLength={20} maxLength={6000}
          placeholder={"e.g. A vehicle sale agreement between a seller and a buyer in Punjab. Ask for the vehicle's make, model, registration number, engine and chassis numbers, sale price, advance paid and balance date. Include clauses on delivery of possession, transfer of registration, who pays the transfer fee, liability for past challans and accidents, and two witnesses."}
          className="w-full rounded-lg border border-line p-3 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500" />
        <p className="text-xs text-muted">The AI writes the questions, the English and Urdu clauses, the formalities and notes for a lawyer to verify. It goes into a <b>draft</b> — nothing is published until you check it in the builder.</p>
      </section>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {!ready && <Alert tone="warning">Add and test an AI connection first (Admin → AI connections).</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending || !ready}>{pending ? <Loader2 className="animate-spin" /> : <Sparkles />}{pending ? "Writing the template…" : "Generate draft template"}</Button>
        {pending && <p className="text-sm text-muted">This usually takes 30 seconds to 2 minutes. Please keep this page open.</p>}
      </div>
    </form>
  );
}
