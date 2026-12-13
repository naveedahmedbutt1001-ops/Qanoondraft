"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2, Highlighter, Loader2, MessageSquarePlus, Pencil, RotateCcw, Scale, Send, Trash2, Undo2,
} from "lucide-react";
import type { DocumentBlock } from "@/lib/engine";
import { locate, type Annotation, type ReviewWork } from "@/lib/review/edits";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type SaveFn = (token: string, work: ReviewWork) => Promise<{ ok?: boolean; savedAt?: string; error?: string }>;
type SubmitFn = (input: { token: string; lawyerName: string; enrolment?: string; decision: "approved" | "changes_requested"; work: ReviewWork }) =>
  Promise<{ ok?: boolean; applied?: number; error?: string }>;

const KIND_STYLE: Record<string, string> = {
  title: "text-center text-xl font-bold tracking-wide",
  heading: "text-center font-semibold",
  preamble: "", recital: "", clause: "",
  signature_block: "mt-6", witness_block: "mt-4",
  note: "text-sm italic text-muted",
};
const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * The lawyer's review screen: edit the wording paragraph by paragraph, or select
 * text to highlight it / attach a comment. Work is autosaved; the decision
 * (Approve / Request revision) applies the wording to the client's document.
 */
export function LawyerEditor({ token, blocks, dir, initialWork, defaultName, clientName, save, submit }: {
  token: string; blocks: DocumentBlock[]; dir: "ltr" | "rtl"; initialWork: ReviewWork | null; defaultName: string; clientName: string;
  save: SaveFn; submit: SubmitFn;
}) {
  const ur = dir === "rtl";
  const [texts, setTexts] = useState<string[]>(() => blocks.map((b, i) => initialWork?.edits?.[String(i)] ?? b.text));
  const [anns, setAnns] = useState<Annotation[]>(initialWork?.annotations ?? []);
  const [notes, setNotes] = useState(initialWork?.notes ?? "");
  const [name, setName] = useState(defaultName);
  const [enrolment, setEnrolment] = useState("");
  const [mode, setMode] = useState<"edit" | "mark">("edit");
  const [pop, setPop] = useState<{ i: number; start: number; end: number; quote: string; x: number; y: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(initialWork ? "saved" : "idle");
  const [confirm, setConfirm] = useState<"approved" | "changes_requested" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ decision: "approved" | "changes_requested"; applied: number } | null>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);

  const work = useMemo<ReviewWork>(() => {
    const edits: Record<string, string> = {};
    texts.forEach((t, i) => { if (t.trim() !== blocks[i].text.trim()) edits[String(i)] = t; });
    return { edits, annotations: anns, notes };
  }, [texts, anns, notes, blocks]);
  const changed = Object.keys(work.edits).map(Number);
  const comments = anns.filter((a) => a.kind === "comment");

  /* ---------- autosave ---------- */
  const doSave = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState("saving");
    const r = await save(token, work);
    if (r.ok) setSaveState("saved"); else { dirty.current = true; setSaveState("error"); }
  }, [save, token, work]);
  useEffect(() => {
    if (!dirty.current) return;
    const h = setTimeout(doSave, 1500);
    return () => clearTimeout(h);
  }, [work, doSave]);
  const touch = () => { dirty.current = true; setSaveState("idle"); };

  /* ---------- editing ---------- */
  const setText = (i: number, v: string) => { touch(); setTexts((t) => t.map((x, j) => (j === i ? v : x))); };
  const undo = (i: number) => setText(i, blocks[i].text);

  /* ---------- selection → highlight / comment ---------- */
  const onSelect = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { setPop(null); return; }
    const range = sel.getRangeAt(0);
    const el = (range.startContainer.nodeType === 1 ? range.startContainer as Element : range.startContainer.parentElement)?.closest("[data-block]");
    const endEl = (range.endContainer.nodeType === 1 ? range.endContainer as Element : range.endContainer.parentElement)?.closest("[data-block]");
    if (!el || el !== endEl || !paperRef.current) { setPop(null); return; }
    const i = Number(el.getAttribute("data-block"));
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.startContainer, range.startOffset);
    const start = pre.toString().length;
    const quote = range.toString();
    if (!quote.trim()) { setPop(null); return; }
    const box = range.getBoundingClientRect();
    const host = paperRef.current.getBoundingClientRect();
    setPop({ i, start, end: start + quote.length, quote, x: box.left - host.left + box.width / 2, y: box.top - host.top });
  };
  const addMark = (kind: Annotation["kind"]) => {
    if (!pop) return;
    const a: Annotation = { id: newId(), i: pop.i, quote: pop.quote, start: pop.start, end: pop.end, kind, note: kind === "comment" ? "" : undefined };
    touch();
    setAnns((x) => [...x, a]);
    setActive(a.id);
    setPop(null);
    window.getSelection()?.removeAllRanges();
    if (kind === "comment") setTimeout(() => document.getElementById(`note-${a.id}`)?.focus(), 50);
  };
  const updateAnn = (id: string, patch: Partial<Annotation>) => { touch(); setAnns((x) => x.map((a) => (a.id === id ? { ...a, ...patch } : a))); };
  const removeAnn = (id: string) => { touch(); setAnns((x) => x.filter((a) => a.id !== id)); };
  const goTo = (i: number, id?: string) => {
    if (id) setActive(id);
    document.querySelector(`[data-row="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* ---------- decision ---------- */
  const send = async (decision: "approved" | "changes_requested") => {
    setBusy(true); setError(null);
    const r = await submit({ token, lawyerName: name, enrolment: enrolment || undefined, decision, work });
    setBusy(false); setConfirm(null);
    if (r.ok) setDone({ decision, applied: r.applied ?? 0 }); else setError(r.error ?? "Something went wrong.");
  };

  if (done) {
    return (
      <Card><CardBody className="py-12 text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
        <h2 className="mt-4 font-serif text-2xl text-navy-900">{done.decision === "approved" ? "Approved — thank you" : "Revision request sent — thank you"}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {clientName} has been notified{done.applied ? `, and your ${done.applied} wording change${done.applied > 1 ? "s were" : " was"} applied to their document` : ""}.
          {comments.length ? ` Your ${comments.length} comment${comments.length > 1 ? "s" : ""} and notes were sent with it.` : ""}
        </p>
      </CardBody></Card>
    );
  }

  let commentNo = 0;
  const numberOf = new Map(anns.filter((a) => a.kind === "comment").map((a) => [a.id, ++commentNo]));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* ---------------- document ---------------- */}
      <div className="min-w-0">
        <div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white/95 p-2 shadow-sm backdrop-blur">
          <div role="tablist" aria-label="Review mode" className="flex rounded-lg bg-navy-50 p-1 text-sm">
            {([["edit", "Edit wording", Pencil], ["mark", "Highlight & comment", Highlighter]] as const).map(([m, label, Icon]) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setPop(null); }}
                className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5", mode === m ? "bg-navy-900 text-white shadow" : "text-navy-800")}>
                <Icon className="size-4" />{label}
              </button>
            ))}
          </div>
          <p className="flex items-center gap-3 px-2 text-xs text-muted">
            <span>{changed.length} change{changed.length === 1 ? "" : "s"} · {comments.length} comment{comments.length === 1 ? "" : "s"}</span>
            <span aria-live="polite" className={cn(saveState === "error" && "text-red-700")}>
              {saveState === "saving" ? <><Loader2 className="inline size-3 animate-spin" /> Saving…</> : saveState === "saved" ? "Saved" : saveState === "error" ? "Not saved — retrying" : ""}
            </span>
          </p>
        </div>
        <p className="mb-3 text-xs text-muted">
          {mode === "edit" ? "Click any paragraph and type to change the wording. Changed paragraphs are marked; use Undo to put a paragraph back."
            : "Select words in the document, then choose Highlight or Comment."}
        </p>

        <div ref={paperRef} className="relative">
          <div dir={dir} lang={ur ? "ur" : "en"} onMouseUp={mode === "mark" ? onSelect : undefined} onKeyUp={mode === "mark" ? onSelect : undefined}
            onTouchEnd={mode === "mark" ? () => setTimeout(onSelect, 350) : undefined}
            className={cn("mx-auto max-w-[800px] rounded-sm bg-white px-6 py-10 text-[15px] leading-relaxed text-ink shadow-[0_2px_16px_rgba(20,43,69,0.12)] sm:px-14 sm:py-14",
              ur ? "font-urdu text-[17px] leading-[2.3]" : "font-serif")}>
            {texts.map((text, i) => {
              const b = blocks[i];
              const isChanged = changed.includes(i);
              const blockAnns = anns.filter((a) => a.i === i);
              return (
                <div key={i} data-row={i} className={cn("group relative mb-3 flex gap-2 rounded", KIND_STYLE[b.kind],
                  isChanged && "bg-amber-50 outline outline-1 outline-amber-300", !text.trim() && "opacity-60")}>
                  {b.number !== undefined && <span className="shrink-0 select-none tabular-nums">{b.number}.</span>}
                  {mode === "edit" ? (
                    <AutoText value={text} onChange={(v) => setText(i, v)} label={`Paragraph ${i + 1}`}
                      className={cn("w-full resize-none bg-transparent outline-none focus:bg-navy-50/50", KIND_STYLE[b.kind])} />
                  ) : (
                    <div data-block={i} className="w-full whitespace-pre-wrap">{renderMarks(text, blockAnns, numberOf, active, setActive)}</div>
                  )}
                  {isChanged && (
                    <button type="button" onClick={() => undo(i)} title="Undo changes to this paragraph"
                      className="absolute -top-3 end-1 hidden items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 font-sans text-[11px] text-white group-hover:flex" dir="ltr">
                      <Undo2 className="size-3" />Undo
                    </button>
                  )}
                  {mode === "edit" && blockAnns.length > 0 && (
                    <span className="absolute -end-7 top-0 hidden rounded-full bg-amber-200 px-1.5 font-sans text-[11px] sm:block" title="Comments on this paragraph">{blockAnns.length}</span>
                  )}
                </div>
              );
            })}
          </div>
          {pop && (
            <div className="absolute z-30 flex -translate-x-1/2 -translate-y-full gap-1 rounded-lg bg-navy-900 p-1 shadow-lg" style={{ left: pop.x, top: pop.y - 6 }}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addMark("highlight")} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-white hover:bg-navy-700"><Highlighter className="size-3.5" />Highlight</button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addMark("comment")} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-white hover:bg-navy-700"><MessageSquarePlus className="size-3.5" />Comment</button>
            </div>
          )}
        </div>
      </div>

      {/* ---------------- side panel ---------------- */}
      <aside className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        <Card><CardBody>
          <h2 className="font-semibold text-navy-900">Comments &amp; highlights</h2>
          {anns.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Switch to <b>Highlight &amp; comment</b>, select words in the draft, and choose an action. Your comments appear here.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {anns.map((a) => {
                const moved = !locate(texts[a.i] ?? "", a);
                return (
                  <li key={a.id} className={cn("rounded-lg border p-3 text-sm", active === a.id ? "border-amber-400 bg-amber-50" : "border-line")}>
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => goTo(a.i, a.id)} className="text-start">
                        {a.kind === "comment" && <span className="me-1 rounded bg-amber-300 px-1.5 text-xs font-semibold">{numberOf.get(a.id)}</span>}
                        <span dir="auto" className={cn("line-clamp-2", a.kind === "highlight" ? "bg-yellow-200" : "bg-amber-100", ur && "font-urdu")}>“{a.quote}”</span>
                      </button>
                      <button type="button" onClick={() => removeAnn(a.id)} aria-label="Remove" className="shrink-0 text-muted hover:text-red-700"><Trash2 className="size-4" /></button>
                    </div>
                    {moved && <p className="mt-1 text-xs text-amber-800">This text was changed since it was marked.</p>}
                    {a.kind === "comment" ? (
                      <textarea id={`note-${a.id}`} dir="auto" rows={2} value={a.note ?? ""} placeholder="Your comment…" maxLength={2000}
                        onChange={(e) => updateAnn(a.id, { note: e.target.value })}
                        className="mt-2 w-full rounded-md border border-line px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500" />
                    ) : (
                      <button type="button" onClick={() => { updateAnn(a.id, { kind: "comment", note: "" }); setTimeout(() => document.getElementById(`note-${a.id}`)?.focus(), 50); }}
                        className="mt-1 text-xs text-navy-800 hover:underline">Add a comment</button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody></Card>

        {changed.length > 0 && (
          <Card><CardBody>
            <h2 className="font-semibold text-navy-900">Wording changes</h2>
            <p className="mt-1 text-xs text-muted">These will be applied to {clientName}&apos;s document when you send your decision.</p>
            <ul className="mt-2 divide-y divide-line text-sm">
              {changed.map((i) => (
                <li key={i} className="flex items-center justify-between gap-2 py-2">
                  <button type="button" onClick={() => goTo(i)} className="truncate text-start hover:underline">
                    {blocks[i].number !== undefined ? `Clause ${blocks[i].number}` : `Paragraph ${i + 1}`}{!texts[i].trim() && " (removed)"}
                  </button>
                  <button type="button" onClick={() => undo(i)} className="flex shrink-0 items-center gap-1 text-xs text-navy-800 hover:underline"><RotateCcw className="size-3" />Undo</button>
                </li>
              ))}
            </ul>
          </CardBody></Card>
        )}

        <Card><CardBody className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900"><Scale className="size-4 text-gold-600" />Your decision</h2>
          <div>
            <Label htmlFor="notes">Notes for {clientName} (optional)</Label>
            <textarea id="notes" dir="auto" rows={4} value={notes} maxLength={5000} onChange={(e) => { touch(); setNotes(e.target.value); }}
              placeholder="e.g. Use stamp paper of Rs. 1,200 and get it attested." className="w-full rounded-lg border border-line p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="lname">Your name</Label><Input id="lname" value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div><Label htmlFor="enrol">Licence / enrolment no.</Label><Input id="enrol" value={enrolment} onChange={(e) => setEnrolment(e.target.value)} placeholder="Optional" /></div>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          {confirm ? (
            <div className="rounded-lg border border-navy-100 bg-navy-50 p-3 text-sm">
              <p className="font-medium text-navy-900">{confirm === "approved" ? "Approve this draft?" : "Send your revision request?"}</p>
              <p className="mt-1 text-muted">
                {changed.length ? `Your ${changed.length} wording change${changed.length > 1 ? "s" : ""} will be applied to ${clientName}'s document. ` : ""}
                {clientName} will be notified with your {comments.length ? "comments and " : ""}notes. You can&apos;t change your decision afterwards.
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" disabled={busy || name.trim().length < 2} onClick={() => send(confirm)}
                  className={confirm === "approved" ? "bg-emerald-700 hover:bg-emerald-800" : ""}>
                  {busy ? <Loader2 className="animate-spin" /> : <Send />}Confirm
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="border-amber-400 text-amber-900 hover:bg-amber-50" disabled={name.trim().length < 2} onClick={() => setConfirm("changes_requested")}>
                <RotateCcw />Request revision
              </Button>
              <Button className="bg-emerald-700 hover:bg-emerald-800" disabled={name.trim().length < 2} onClick={() => setConfirm("approved")}>
                <CheckCircle2 />Approve
              </Button>
            </div>
          )}
        </CardBody></Card>
      </aside>
    </div>
  );
}

/** Textarea that grows with its content and looks like the paragraph it edits. */
function AutoText({ value, onChange, className, label }: { value: string; onChange: (v: string) => void; className?: string; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} aria-label={label} rows={1} value={value} onChange={(e) => onChange(e.target.value)} className={className} spellCheck />;
}

/** Paragraph text with highlights and numbered comment marks. */
export function renderMarks(text: string, anns: Annotation[], numberOf: Map<string, number>, active?: string | null, onPick?: (id: string) => void) {
  const spans = anns.map((a) => ({ a, at: locate(text, a) })).filter((x): x is { a: Annotation; at: [number, number] } => !!x.at)
    .sort((x, y) => x.at[0] - y.at[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  for (const { a, at: [s, e] } of spans) {
    if (s < pos) continue;            // overlapping marks: show the first
    if (s > pos) out.push(text.slice(pos, s));
    const n = numberOf.get(a.id);
    out.push(
      // The comment number is drawn with CSS (::after), so it never becomes part of the selectable text.
      <mark key={a.id} data-ann={a.id} data-n={n} onClick={() => onPick?.(a.id)}
        className={cn("cursor-pointer rounded-sm px-0.5 text-inherit", a.kind === "comment" ? "bg-amber-200 underline decoration-amber-600 decoration-2 underline-offset-4" : "bg-yellow-200",
          n !== undefined && "after:ms-0.5 after:align-super after:font-sans after:text-[10px] after:font-bold after:text-amber-800 after:content-[attr(data-n)]",
          active === a.id && "ring-2 ring-amber-500")}>
        {text.slice(s, e)}
      </mark>,
    );
    pos = e;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}
