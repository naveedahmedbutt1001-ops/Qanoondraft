"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Copy, Loader2, Plus, Save, Send, Trash2, XCircle } from "lucide-react";
import {
  assemble, lintTemplate, MissingValueError, validateForm,
  type Bilingual, type ClauseDef, type ClauseKind, type Condition, type FieldDef, type FieldType, type FormData,
  type Formalities, type Jurisdiction, type Lang, type SectionDef, type TemplateDefinition,
} from "@/lib/engine";
import { sampleData } from "@/lib/engine/sample-data";
import { renderHtml } from "@/lib/engine/render/html";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Draft = {
  sections: SectionDef[]; fields: FieldDef[]; clauses: ClauseDef[]; languages: Lang[];
  formalities: Formalities; isPlaceholder: boolean; legalBasis: string | null; changeNotes?: string | null;
};
type Status = "draft" | "under_review" | "approved" | "published" | "archived";
type Review = { reviewer_name: string; decision: string; notes: string | null; reviewed_at: string; languages_reviewed: string[] };

const FIELD_TYPES: FieldType[] = ["text", "textarea", "select", "radio", "checkbox", "date", "cnic", "phone", "email", "number", "currency"];
const CLAUSE_KINDS: ClauseKind[] = ["title", "heading", "preamble", "recital", "clause", "signature_block", "witness_block", "note"];
const OPS = ["eq", "neq", "in", "notIn", "gt", "gte", "lt", "lte", "truthy", "falsy"] as const;
const TABS = ["Settings", "Sections", "Fields", "Clauses", "Preview"] as const;

const move = <T,>(arr: T[], i: number, d: -1 | 1) => {
  const j = i + d; if (j < 0 || j >= arr.length) return arr;
  const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a;
};
const keyify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1") || "field";

export function TemplateBuilder(props: {
  versionId: string; title: string; status: Status; initial: Draft; canEdit: boolean; reviews: Review[];
  meta: { documentName: Bilingual; variantName: Bilingual; jurisdiction: Jurisdiction; versionNumber: number };
  save: (id: string, def: Draft) => Promise<{ ok?: true; error?: string }>;
  transition: (id: string, to: "under_review" | "draft" | "published" | "archived") => Promise<{ ok?: true; error?: string }>;
  publishForUserReview?: (id: string) => Promise<{ ok?: true; error?: string }>;
  reviewBasis?: "platform" | "user_lawyer";
}) {
  const [confirmUnreviewed, setConfirmUnreviewed] = useState(false);
  const editable = props.canEdit && props.status === "draft";
  const [d, setD] = useState<Draft>(props.initial);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Fields");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const update = (patch: Partial<Draft>) => { setD((x) => ({ ...x, ...patch })); setDirty(true); setMsg(null); };

  const tpl: TemplateDefinition = useMemo(() => ({
    versionId: props.versionId, versionNumber: props.meta.versionNumber, documentName: props.meta.documentName,
    variantName: props.meta.variantName, jurisdiction: props.meta.jurisdiction, languages: d.languages,
    isPlaceholder: d.isPlaceholder, formalities: d.formalities, sections: d.sections, fields: d.fields, clauses: d.clauses,
  }), [d, props.versionId, props.meta]);
  const problems = useMemo(() => lintTemplate(tpl), [tpl]);

  const run = async (fn: () => Promise<{ ok?: true; error?: string }>, okText: string) => {
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    if (r.error) setMsg({ tone: "error", text: r.error });
    else { setMsg({ tone: "success", text: okText }); setDirty(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-navy-900">{props.title}</h1>
          <div className="mt-1 flex gap-2"><Badge>{props.status.replace("_", " ")}</Badge>{d.isPlaceholder && <Badge tone="danger">placeholder — cannot be approved</Badge>}
            {props.reviewBasis === "user_lawyer" && <Badge tone="warning">drafting template — users' own lawyers review</Badge>}
            {!editable && <Badge tone="warning">read-only{props.status !== "draft" ? " — create a new version to change" : ""}</Badge>}</div>
        </div>
        {props.canEdit && (
          <div className="flex flex-wrap gap-2">
            {editable && <Button onClick={() => run(() => props.save(props.versionId, d), "Saved.")} disabled={busy || !dirty}>{busy ? <Loader2 className="animate-spin" /> : <Save />}Save draft</Button>}
            {editable && <Button variant="gold" disabled={busy || dirty || problems.length > 0}
              title={dirty ? "Save first" : problems.length ? "Fix the problems listed" : undefined}
              onClick={() => run(() => props.transition(props.versionId, "under_review"), "Submitted for legal review.")}><Send />Submit for legal review</Button>}
            {props.publishForUserReview && (props.status === "draft" || props.status === "under_review") && !d.isPlaceholder && (
              confirmUnreviewed ? (
                <span className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs text-amber-900">
                  Publish without platform legal review? Users will be told to have their own lawyer check every document.
                  <Button size="sm" disabled={busy || dirty || problems.length > 0} onClick={() => { setConfirmUnreviewed(false); run(() => props.publishForUserReview!(props.versionId), "Published as a drafting template (users' own lawyers review)."); }}>Publish</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmUnreviewed(false)}>Cancel</Button>
                </span>
              ) : (
                <Button variant="outline" disabled={busy || dirty || problems.length > 0} onClick={() => setConfirmUnreviewed(true)}>Publish without legal review</Button>
              )
            )}
            {props.status === "under_review" && <Button variant="outline" disabled={busy} onClick={() => run(() => props.transition(props.versionId, "draft"), "Returned to draft.")}>Withdraw to draft</Button>}
            {props.status === "approved" && <Button variant="gold" disabled={busy} onClick={() => run(() => props.transition(props.versionId, "published"), "Published. This version is now live; the previous one was archived.")}>Publish</Button>}
            {(props.status === "draft" || props.status === "approved") && <Button variant="ghost" disabled={busy} onClick={() => run(() => props.transition(props.versionId, "archived"), "Archived.")}>Archive</Button>}
          </div>
        )}
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {dirty && <p className="text-xs text-amber-700">Unsaved changes</p>}

      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div>
          <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={cn("border-b-2 px-3 py-2 text-sm", tab === t ? "border-gold-500 font-medium" : "border-transparent text-muted")}>
                {t}{t === "Fields" && ` (${d.fields.length})`}{t === "Clauses" && ` (${d.clauses.length})`}{t === "Sections" && ` (${d.sections.length})`}
              </button>
            ))}
          </div>
          <fieldset disabled={!editable} className="min-w-0">
            {tab === "Settings" && <SettingsTab d={d} update={update} />}
            {tab === "Sections" && <SectionsTab d={d} update={update} />}
            {tab === "Fields" && <FieldsTab d={d} update={update} />}
            {tab === "Clauses" && <ClausesTab d={d} update={update} />}
          </fieldset>
          {tab === "Preview" && <PreviewTab tpl={tpl} />}
        </div>

        <aside className="space-y-4">
          <Card><CardBody className="p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              {problems.length ? <XCircle className="size-4 text-red-600" /> : <CheckCircle2 className="size-4 text-emerald-600" />}Checks
            </h2>
            {problems.length ? <ul className="list-disc space-y-1 ps-4 text-xs text-red-800">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
              : <p className="text-xs text-muted">No structural problems. Legal content is for the reviewer.</p>}
          </CardBody></Card>
          <Card><CardBody className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Placeholders</h2>
            <p className="mb-2 text-xs text-muted">Use in clause text. Filters: <code>|date</code> <code>|amount</code> <code>|upper</code>; optional: <code>{"{{key?}}"}</code>; in repeating clauses <code>{"{{$index}}"}</code>.</p>
            <div className="flex max-h-64 flex-wrap gap-1 overflow-auto">
              {d.fields.map((f) => (
                <button key={f.key} type="button" onClick={() => navigator.clipboard?.writeText(`{{${f.key}}}`)} title="Copy"
                  className="inline-flex items-center gap-1 rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-navy-100"><Copy className="size-3" />{f.key}</button>
              ))}
            </div>
          </CardBody></Card>
          {props.reviews.length > 0 && (
            <Card><CardBody className="p-4">
              <h2 className="mb-2 text-sm font-semibold">Legal reviews</h2>
              <ul className="space-y-2 text-xs">{props.reviews.map((r, i) => (
                <li key={i}><Badge tone={r.decision === "approved" ? "success" : "warning"}>{r.decision.replace("_", " ")}</Badge> {r.reviewer_name} · {new Date(r.reviewed_at).toLocaleDateString()} · {r.languages_reviewed.join("+")}
                  {r.notes && <p className="mt-1 whitespace-pre-wrap text-muted">{r.notes}</p>}</li>
              ))}</ul>
            </CardBody></Card>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------ Settings ------------------------------ */

function SettingsTab({ d, update }: { d: Draft; update: (p: Partial<Draft>) => void }) {
  const f = d.formalities;
  const setF = (patch: Partial<Formalities>) => update({ formalities: { ...f, ...patch } });
  return (
    <Card><CardBody className="space-y-6">
      <div>
        <Label>Languages offered</Label>
        <div className="flex gap-4 text-sm">
          {(["en", "ur"] as Lang[]).map((l) => (
            <label key={l} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900" checked={d.languages.includes(l)}
              onChange={(e) => update({ languages: e.target.checked ? [...d.languages, l] : d.languages.filter((x) => x !== l) })} />{l === "en" ? "English" : "Urdu"}</label>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">The legal reviewer must review every language offered before approval.</p>
      </div>
      <div>
        <Label>Formalities (shown to users as warnings)</Label>
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          {([["stampPaper", "Stamp paper"], ["notarization", "Notarisation"], ["attestation", "Attestation"], ["registration", "Registration"], ["courtFiling", "Court filing"], ["lawyerReview", "Recommend lawyer review"]] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900"
              checked={k === "lawyerReview" ? f.lawyerReview !== false : !!f[k]} onChange={(e) => setF({ [k]: e.target.checked })} />{label}</label>
          ))}
          <label className="flex items-center gap-2">Witnesses required
            <Input type="number" min={0} max={10} className="h-8 w-20" value={f.witnesses ?? 0} onChange={(e) => setF({ witnesses: Number(e.target.value) || undefined })} /></label>
        </div>
      </div>
      <div>
        <Label htmlFor="legalBasis">Legal basis and references</Label>
        <textarea id="legalBasis" rows={4} value={d.legalBasis ?? ""} onChange={(e) => update({ legalBasis: e.target.value || null })}
          className="w-full rounded-lg border border-line p-3 text-sm" placeholder="To be completed and verified by the legal reviewer." />
      </div>
      <div>
        <Label htmlFor="notes">Change notes for this version</Label>
        <Input id="notes" value={d.changeNotes ?? ""} onChange={(e) => update({ changeNotes: e.target.value })} />
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-navy-900" checked={d.isPlaceholder} onChange={(e) => update({ isPlaceholder: e.target.checked })} />
        <span>Placeholder / test template. Outputs are watermarked and the version can never be approved or published.</span></label>
    </CardBody></Card>
  );
}

/* ------------------------------ Sections ------------------------------ */

function SectionsTab({ d, update }: { d: Draft; update: (p: Partial<Draft>) => void }) {
  const set = (i: number, s: SectionDef) => update({ sections: d.sections.map((x, j) => (j === i ? s : x)) });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Each section is one step of the form, in this order.</p>
      {d.sections.map((s, i) => (
        <Card key={i}><CardBody className="space-y-3 p-4">
          <Row onUp={() => update({ sections: move(d.sections, i, -1) })} onDown={() => update({ sections: move(d.sections, i, 1) })}
            onDelete={() => update({ sections: d.sections.filter((_, j) => j !== i), fields: d.fields.filter((f) => f.section !== s.key) })}
            label={`${i + 1}. ${s.title.en || s.key}`} deleteNote={`Deletes ${d.fields.filter((f) => f.section === s.key).length} field(s)`} />
          <div className="grid gap-3 sm:grid-cols-3">
            <TextIn label="Key" value={s.key} mono onChange={(v) => {
              const key = keyify(v);
              update({ sections: d.sections.map((x, j) => (j === i ? { ...x, key } : x)), fields: d.fields.map((f) => (f.section === s.key ? { ...f, section: key } : f)) });
            }} />
            <TextIn label="Title (English)" value={s.title.en} onChange={(v) => set(i, { ...s, title: { ...s.title, en: v } })} />
            <TextIn label="Title (Urdu)" value={s.title.ur} ur onChange={(v) => set(i, { ...s, title: { ...s.title, ur: v } })} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={!!s.repeat}
            onChange={(e) => set(i, { ...s, repeat: e.target.checked ? { min: 1, max: 5, itemLabel: { en: "Item", ur: "اندراج" } } : undefined })} />
            Repeating section (witnesses, parties, properties…)</label>
          {s.repeat && (
            <div className="grid gap-3 sm:grid-cols-4">
              <TextIn label="Min" type="number" value={String(s.repeat.min)} onChange={(v) => set(i, { ...s, repeat: { ...s.repeat!, min: Number(v) || 0 } })} />
              <TextIn label="Max" type="number" value={String(s.repeat.max)} onChange={(v) => set(i, { ...s, repeat: { ...s.repeat!, max: Number(v) || 1 } })} />
              <TextIn label="Item label (EN)" value={s.repeat.itemLabel.en} onChange={(v) => set(i, { ...s, repeat: { ...s.repeat!, itemLabel: { ...s.repeat!.itemLabel, en: v } } })} />
              <TextIn label="Item label (UR)" ur value={s.repeat.itemLabel.ur} onChange={(v) => set(i, { ...s, repeat: { ...s.repeat!, itemLabel: { ...s.repeat!.itemLabel, ur: v } } })} />
            </div>
          )}
          <ConditionEditor label="Show this section only when" value={s.showWhen} fields={d.fields} onChange={(c) => set(i, { ...s, showWhen: c })} />
        </CardBody></Card>
      ))}
      <Button variant="outline" onClick={() => update({ sections: [...d.sections, { key: `section_${d.sections.length + 1}`, title: { en: "New section", ur: "نیا حصہ" } }] })}><Plus />Add section</Button>
    </div>
  );
}

/* ------------------------------ Fields ------------------------------ */

function FieldsTab({ d, update }: { d: Draft; update: (p: Partial<Draft>) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const set = (i: number, f: FieldDef) => update({ fields: d.fields.map((x, j) => (j === i ? f : x)) });
  if (!d.sections.length) return <Alert tone="info">Add a section first.</Alert>;
  return (
    <div className="space-y-4">
      {d.sections.map((s) => (
        <div key={s.key}>
          <h3 className="mb-2 text-sm font-semibold text-navy-900">{s.title.en} {s.repeat && <Badge>repeating</Badge>}</h3>
          <div className="space-y-2">
            {d.fields.map((f, i) => f.section !== s.key ? null : (
              <Card key={i}><CardBody className="p-3">
                <button type="button" className="flex w-full items-center justify-between text-left text-sm" onClick={() => setOpen(open === i ? null : i)}>
                  <span><code className="me-2 text-xs text-muted">{f.key}</code>{f.label.en}{f.required && <span className="text-red-600"> *</span>}</span>
                  <span className="flex items-center gap-2 text-xs text-muted">{f.type}{(f.showWhen || f.requiredWhen) && <Badge tone="gold">conditional</Badge>}</span>
                </button>
                {open === i && <FieldEditor f={f} d={d} onChange={(nf) => set(i, nf)}
                  onDelete={() => { update({ fields: d.fields.filter((_, j) => j !== i) }); setOpen(null); }}
                  onMove={(dir) => { update({ fields: move(d.fields, i, dir) }); setOpen(i + dir); }} />}
              </CardBody></Card>
            ))}
            <Button size="sm" variant="outline" onClick={() => {
              update({ fields: [...d.fields, { key: `${s.key}_field_${d.fields.length + 1}`, section: s.key, type: "text", label: { en: "New field", ur: "نیا خانہ" } }] });
              setOpen(d.fields.length);
            }}><Plus />Add field to {s.title.en}</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function FieldEditor({ f, d, onChange, onDelete, onMove }: { f: FieldDef; d: Draft; onChange: (f: FieldDef) => void; onDelete: () => void; onMove: (d: -1 | 1) => void }) {
  const v = f.validation ?? {};
  const setV = (patch: Partial<NonNullable<FieldDef["validation"]>>) => onChange({ ...f, validation: { ...v, ...patch } });
  const hasOptions = f.type === "select" || f.type === "radio";
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <Row onUp={() => onMove(-1)} onDown={() => onMove(1)} onDelete={onDelete} label="" />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextIn label="Key (used in clauses)" mono value={f.key} onChange={(x) => onChange({ ...f, key: keyify(x) })} />
        <div><Label>Type</Label><select value={f.type} onChange={(e) => onChange({ ...f, type: e.target.value as FieldType })} className="h-10 w-full rounded-lg border border-line px-2 text-sm">{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><Label>Section</Label><select value={f.section} onChange={(e) => onChange({ ...f, section: e.target.value })} className="h-10 w-full rounded-lg border border-line px-2 text-sm">{d.sections.map((s) => <option key={s.key} value={s.key}>{s.title.en}</option>)}</select></div>
        <TextIn label="Label (English)" value={f.label.en} onChange={(x) => onChange({ ...f, label: { ...f.label, en: x } })} />
        <TextIn label="Label (Urdu)" ur value={f.label.ur} onChange={(x) => onChange({ ...f, label: { ...f.label, ur: x } })} />
        <TextIn label="Placeholder" value={f.placeholder ?? ""} onChange={(x) => onChange({ ...f, placeholder: x || undefined })} />
        <TextIn label="Help (English)" value={f.help?.en ?? ""} onChange={(x) => onChange({ ...f, help: x ? { en: x, ur: f.help?.ur ?? "" } : undefined })} />
        <TextIn label="Help (Urdu)" ur value={f.help?.ur ?? ""} onChange={(x) => onChange({ ...f, help: { en: f.help?.en ?? "", ur: x } })} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900" checked={!!f.required} onChange={(e) => onChange({ ...f, required: e.target.checked })} />Required</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900" checked={!!f.sensitive} onChange={(e) => onChange({ ...f, sensitive: e.target.checked })} />Sensitive (masked in lists/logs)</label>
      </div>
      {hasOptions && <OptionsEditor f={f} onChange={onChange} />}
      <div className="grid gap-3 sm:grid-cols-4">
        {(f.type === "text" || f.type === "textarea") && <>
          <TextIn label="Min length" type="number" value={v.minLength?.toString() ?? ""} onChange={(x) => setV({ minLength: x ? Number(x) : undefined })} />
          <TextIn label="Max length" type="number" value={v.maxLength?.toString() ?? ""} onChange={(x) => setV({ maxLength: x ? Number(x) : undefined })} />
          <TextIn label="Pattern (regex)" mono value={v.pattern ?? ""} onChange={(x) => setV({ pattern: x || undefined })} />
        </>}
        {(f.type === "number" || f.type === "currency") && <>
          <TextIn label="Minimum" type="number" value={v.min?.toString() ?? ""} onChange={(x) => setV({ min: x ? Number(x) : undefined })} />
          <TextIn label="Maximum" type="number" value={v.max?.toString() ?? ""} onChange={(x) => setV({ max: x ? Number(x) : undefined })} />
        </>}
        {f.type === "date" && <div className="flex gap-4 text-sm sm:col-span-4">
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900" checked={!!v.notFuture} onChange={(e) => setV({ notFuture: e.target.checked || undefined })} />Not in the future</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-navy-900" checked={!!v.notPast} onChange={(e) => setV({ notPast: e.target.checked || undefined })} />Not in the past</label>
        </div>}
      </div>
      <ConditionEditor label="Show only when" value={f.showWhen} fields={d.fields.filter((x) => x.key !== f.key)} onChange={(c) => onChange({ ...f, showWhen: c })} />
      <ConditionEditor label="Required only when" value={f.requiredWhen} fields={d.fields.filter((x) => x.key !== f.key)} onChange={(c) => onChange({ ...f, requiredWhen: c })} />
    </div>
  );
}

function OptionsEditor({ f, onChange }: { f: FieldDef; onChange: (f: FieldDef) => void }) {
  const opts = f.options ?? [];
  const set = (o: typeof opts) => onChange({ ...f, options: o });
  return (
    <div>
      <Label>Options</Label>
      <div className="space-y-2">
        {opts.map((o, i) => (
          <div key={i} className="grid grid-cols-[1fr_1.5fr_1.5fr_auto] gap-2">
            <Input className="h-9 font-mono text-xs" value={o.value} placeholder="value" onChange={(e) => set(opts.map((x, j) => (j === i ? { ...x, value: keyify(e.target.value) } : x)))} />
            <Input className="h-9" value={o.label.en} placeholder="English label" onChange={(e) => set(opts.map((x, j) => (j === i ? { ...x, label: { ...x.label, en: e.target.value } } : x)))} />
            <Input className="h-9 font-urdu" dir="rtl" value={o.label.ur} placeholder="اردو" onChange={(e) => set(opts.map((x, j) => (j === i ? { ...x, label: { ...x.label, ur: e.target.value } } : x)))} />
            <Button type="button" size="sm" variant="ghost" aria-label="Remove option" onClick={() => set(opts.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => set([...opts, { value: `option_${opts.length + 1}`, label: { en: "", ur: "" } }])}><Plus />Option</Button>
      </div>
    </div>
  );
}

/* ------------------------------ Clauses ------------------------------ */

function ClausesTab({ d, update }: { d: Draft; update: (p: Partial<Draft>) => void }) {
  const set = (i: number, c: ClauseDef) => update({ clauses: d.clauses.map((x, j) => (j === i ? c : x)) });
  const repeatSections = d.sections.filter((s) => s.repeat);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Approved text for each language is used exactly as written. Nothing is machine-translated.</p>
      {d.clauses.map((c, i) => (
        <Card key={i}><CardBody className="space-y-3 p-4">
          <Row label={`${i + 1}. ${c.key}`} onUp={() => update({ clauses: move(d.clauses, i, -1) })} onDown={() => update({ clauses: move(d.clauses, i, 1) })}
            onDelete={() => update({ clauses: d.clauses.filter((_, j) => j !== i) })} />
          <div className="grid gap-3 sm:grid-cols-4">
            <TextIn label="Key" mono value={c.key} onChange={(v) => set(i, { ...c, key: keyify(v) })} />
            <div><Label>Kind</Label><select value={c.kind} onChange={(e) => set(i, { ...c, kind: e.target.value as ClauseKind })} className="h-10 w-full rounded-lg border border-line px-2 text-sm">{CLAUSE_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
            <div><Label>Repeat for each</Label><select value={c.repeatOver ?? ""} onChange={(e) => set(i, { ...c, repeatOver: e.target.value || undefined })} className="h-10 w-full rounded-lg border border-line px-2 text-sm">
              <option value="">—</option>{repeatSections.map((s) => <option key={s.key} value={s.key}>{s.title.en}</option>)}</select></div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="size-4 accent-navy-900" checked={c.numbered ?? c.kind === "clause"} onChange={(e) => set(i, { ...c, numbered: e.target.checked })} />Numbered</label>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {d.languages.map((l) => (
              <div key={l}>
                <Label>{l === "en" ? "English text" : "Urdu text"}</Label>
                <textarea rows={5} dir={l === "ur" ? "rtl" : "ltr"} lang={l} value={c.body[l] ?? ""} onChange={(e) => set(i, { ...c, body: { ...c.body, [l]: e.target.value } })}
                  className={cn("w-full rounded-lg border border-line p-3 text-sm", l === "ur" && "font-urdu text-base")} />
              </div>
            ))}
          </div>
          <ConditionEditor label="Include only when" value={c.includeWhen} fields={d.fields} onChange={(x) => set(i, { ...c, includeWhen: x })} />
        </CardBody></Card>
      ))}
      <Button variant="outline" onClick={() => update({ clauses: [...d.clauses, { key: `clause_${d.clauses.length + 1}`, kind: "clause", body: { en: "", ur: "" } }] })}><Plus />Add clause</Button>
    </div>
  );
}

/* ------------------------------ Preview ------------------------------ */

function PreviewTab({ tpl }: { tpl: TemplateDefinition }) {
  const [lang, setLang] = useState<Lang>(tpl.languages[0] ?? "en");
  const [json, setJson] = useState(() => JSON.stringify(sampleData(tpl), null, 2));
  const result = useMemo(() => {
    let data: FormData;
    try { data = JSON.parse(json); } catch { return { html: null, errors: [], parseError: "Sample answers are not valid JSON." }; }
    const v = validateForm(tpl, data);
    try {
      return { html: renderHtml(assemble(tpl, v.clean, lang), { forScreen: true, urduFont: { family: "Noto Nastaliq Urdu", url: `${window.location.origin}/fonts/NotoNastaliqUrdu-Regular.ttf` } }), errors: v.errors };
    } catch (e) {
      return { html: null, errors: v.errors, fatal: e instanceof MissingValueError ? `Clause "${e.clauseKey}" is missing values for: ${e.keys.join(", ")}` : String(e) };
    }
  }, [json, tpl, lang]);
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="space-y-2">
        <div className="flex gap-2">
          {tpl.languages.map((l) => <Button key={l} size="sm" variant={lang === l ? "primary" : "outline"} onClick={() => setLang(l)}>{l === "en" ? "English" : "اردو"}</Button>)}
          <Button size="sm" variant="ghost" onClick={() => setJson(JSON.stringify(sampleData(tpl), null, 2))}>Reset answers</Button>
        </div>
        <Label htmlFor="sample">Sample answers (edit to test conditions)</Label>
        <textarea id="sample" value={json} onChange={(e) => setJson(e.target.value)} rows={24} className="w-full rounded-lg border border-line p-2 font-mono text-xs" spellCheck={false} />
        {result && "parseError" in result && <p className="text-xs text-red-700">{result.parseError}</p>}
        {!!result?.errors.length && <ul className="list-disc ps-4 text-xs text-amber-800">{result.errors.slice(0, 8).map((e) => <li key={e.path}>{e.path}: {e.message.en}</li>)}</ul>}
      </div>
      <div>
        {result && "fatal" in result && <Alert tone="error">{result.fatal}</Alert>}
        {result?.html && <iframe title="Template preview" sandbox="" srcDoc={result.html} className="h-[75vh] w-full rounded-lg border border-line bg-white" />}
      </div>
    </div>
  );
}

/* ------------------------------ Shared bits ------------------------------ */

function ConditionEditor({ label, value, fields, onChange }: { label: string; value?: Condition; fields: FieldDef[]; onChange: (c?: Condition) => void }) {
  const simple = !value || ("field" in value);
  const [advanced, setAdvanced] = useState(!simple);
  const [text, setText] = useState(value ? JSON.stringify(value, null, 1) : "");
  const [err, setErr] = useState<string | null>(null);
  const rule = value && "field" in value ? value : undefined;
  const target = fields.find((f) => f.key === rule?.field);
  const needsValue = rule && rule.op !== "truthy" && rule.op !== "falsy";

  return (
    <div className="rounded-lg bg-navy-50/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-navy-900">{label}</span>
        <button type="button" className="text-xs text-navy-800 underline" onClick={() => setAdvanced(!advanced)}>{advanced ? "Simple" : "Advanced (all/any/not)"}</button>
      </div>
      {advanced ? (
        <>
          <textarea rows={3} value={text} onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value.trim()) { setErr(null); onChange(undefined); return; }
            try { onChange(JSON.parse(e.target.value)); setErr(null); } catch { setErr("Invalid JSON"); }
          }} className="w-full rounded border border-line p-2 font-mono text-xs" placeholder='{"all":[{"field":"purpose","op":"eq","value":"property"}]}' />
          {err && <p className="text-xs text-red-700">{err}</p>}
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <select value={rule?.field ?? ""} onChange={(e) => onChange(e.target.value ? { field: e.target.value, op: "eq", value: fields.find((f) => f.key === e.target.value)?.options?.[0]?.value ?? "" } as Condition : undefined)}
            className="h-9 rounded border border-line px-2 text-xs"><option value="">Always</option>{fields.map((f) => <option key={f.key} value={f.key}>{f.key}</option>)}</select>
          {rule && <select value={rule.op} onChange={(e) => {
            const op = e.target.value as (typeof OPS)[number];
            onChange(op === "truthy" || op === "falsy" ? { field: rule.field, op } : op === "in" || op === "notIn" ? { field: rule.field, op, value: [] } : { field: rule.field, op, value: "" } as Condition);
          }} className="h-9 rounded border border-line px-2 text-xs">{OPS.map((o) => <option key={o}>{o}</option>)}</select>}
          {needsValue && (target?.options && (rule.op === "eq" || rule.op === "neq") ? (
            <select value={String((rule as { value: unknown }).value)} onChange={(e) => onChange({ ...rule, value: e.target.value } as Condition)} className="h-9 rounded border border-line px-2 text-xs">
              {target.options.map((o) => <option key={o.value} value={o.value}>{o.label.en}</option>)}</select>
          ) : (
            <Input className="h-9 w-48 text-xs" value={Array.isArray((rule as { value: unknown }).value) ? ((rule as { value: string[] }).value).join(",") : String((rule as { value: unknown }).value ?? "")}
              placeholder={rule.op === "in" || rule.op === "notIn" ? "a,b,c" : "value"}
              onChange={(e) => onChange({ ...rule, value: rule.op === "in" || rule.op === "notIn" ? e.target.value.split(",").map((s) => s.trim()).filter(Boolean)
                : ["gt", "gte", "lt", "lte"].includes(rule.op) ? Number(e.target.value) : e.target.value } as Condition)} />
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, onUp, onDown, onDelete, deleteNote }: { label: string; onUp: () => void; onDown: () => void; onDelete: () => void; deleteNote?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex gap-1">
        <Button type="button" size="sm" variant="ghost" aria-label="Move up" onClick={onUp}><ArrowUp /></Button>
        <Button type="button" size="sm" variant="ghost" aria-label="Move down" onClick={onDown}><ArrowDown /></Button>
        <Button type="button" size="sm" variant="ghost" aria-label="Delete" title={deleteNote} onClick={onDelete}><Trash2 className="text-red-700" /></Button>
      </span>
    </div>
  );
}

function TextIn({ label, value, onChange, ur, mono, type = "text" }: { label: string; value: string; onChange: (v: string) => void; ur?: boolean; mono?: boolean; type?: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} dir={ur ? "rtl" : undefined} lang={ur ? "ur" : undefined}
        className={cn("h-10", ur && "font-urdu", mono && "font-mono text-xs")} />
    </div>
  );
}
