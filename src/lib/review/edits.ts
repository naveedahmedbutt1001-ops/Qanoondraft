/**
 * Lawyer review: wording edits, highlights and comments on a generated document.
 * Pure functions, shared by the lawyer's editor (browser), the server and tests.
 */
import type { DocumentBlock } from "@/lib/engine";

export interface Annotation {
  id: string;
  /** index of the paragraph (block) it belongs to */
  i: number;
  /** the selected words, kept so the mark can be found again after wording changes */
  quote: string;
  start: number;
  end: number;
  kind: "highlight" | "comment";
  note?: string;
}

/** What the lawyer is working on: changed paragraphs (by index), marks and general notes. */
export interface ReviewWork {
  edits: Record<string, string>;
  annotations: Annotation[];
  notes: string;
}

export interface AppliedEdit { i: number; before: string; after: string; label?: string }

export const LIMITS = { text: 8000, notes: 5000, note: 2000, quote: 1000, annotations: 300, edits: 400 };

const clean = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** Check and tidy the lawyer's work against the document's current paragraphs. */
export function sanitizeWork(blocks: DocumentBlock[], raw: unknown): { ok: true; work: ReviewWork } | { ok: false; error: string } {
  const w = (raw && typeof raw === "object" ? raw : {}) as Partial<ReviewWork>;
  const edits: Record<string, string> = {};
  const rawEdits = w.edits && typeof w.edits === "object" ? Object.entries(w.edits) : [];
  if (rawEdits.length > LIMITS.edits) return { ok: false, error: "Too many changed paragraphs." };
  for (const [k, v] of rawEdits) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= blocks.length || typeof v !== "string") return { ok: false, error: "The document changed. Reload the page." };
    const text = clean(v);
    if (text.length > LIMITS.text) return { ok: false, error: `Paragraph ${i + 1} is too long.` };
    if (text.trim() !== blocks[i].text.trim()) edits[String(i)] = text;
  }
  const anns: Annotation[] = [];
  const rawAnns = Array.isArray(w.annotations) ? w.annotations : [];
  if (rawAnns.length > LIMITS.annotations) return { ok: false, error: "Too many comments." };
  for (const a of rawAnns) {
    if (!a || typeof a !== "object") continue;
    const i = Number(a.i);
    if (!Number.isInteger(i) || i < 0 || i >= blocks.length) continue;
    const quote = clean(String(a.quote ?? "")).slice(0, LIMITS.quote);
    if (!quote.trim()) continue;
    anns.push({
      id: String(a.id ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || Math.random().toString(36).slice(2, 10),
      i, quote, start: Math.max(0, Number(a.start) || 0), end: Math.max(0, Number(a.end) || 0),
      kind: a.kind === "comment" ? "comment" : "highlight",
      note: a.note ? clean(String(a.note)).slice(0, LIMITS.note) : undefined,
    });
  }
  return { ok: true, work: { edits, annotations: anns, notes: clean(String(w.notes ?? "")).slice(0, LIMITS.notes) } };
}

/** The paragraphs after the lawyer's changes. Emptied paragraphs are removed; numbering closes up. */
export function applyEdits(blocks: DocumentBlock[], edits: Record<string, string>): { blocks: DocumentBlock[]; changes: AppliedEdit[] } {
  const changes: AppliedEdit[] = [];
  const next: DocumentBlock[] = [];
  blocks.forEach((b, i) => {
    const e = edits[String(i)];
    if (e !== undefined && e.trim() !== b.text.trim()) {
      changes.push({ i, before: b.text, after: e.trim(), label: b.number !== undefined ? `Clause ${b.number}` : `Paragraph ${i + 1}` });
    }
    const text = e !== undefined ? e.trim() : b.text;
    if (text) next.push({ ...b, text });
  });
  let n = 0;
  for (const b of next) if (b.number !== undefined) b.number = ++n;
  return { blocks: next, changes };
}

/** Where an annotation sits in the paragraph's current text (it may have moved after edits). */
export function locate(text: string, a: Pick<Annotation, "quote" | "start" | "end">): [number, number] | null {
  if (a.end > a.start && text.slice(a.start, a.end) === a.quote) return [a.start, a.end];
  const at = text.indexOf(a.quote);
  return at >= 0 ? [at, at + a.quote.length] : null;
}

/** Word-level differences between two versions of a paragraph. */
export type DiffPart = { type: "same" | "del" | "ins"; text: string };
export function diffWords(a: string, b: string): DiffPart[] {
  const A = a.match(/\s+|[^\s]+/g) ?? [];
  const B = b.match(/\s+|[^\s]+/g) ?? [];
  if (A.length * B.length > 4_000_000) return [{ type: "del", text: a }, { type: "ins", text: b }];
  // LCS table, then walk back
  const dp: Uint16Array[] = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
    dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const out: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += text; else out.push({ type, text });
  };
  let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { push("same", A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push("del", A[i++]);
    else push("ins", B[j++]);
  }
  while (i < A.length) push("del", A[i++]);
  while (j < B.length) push("ins", B[j++]);
  return out;
}

export function summary(changes: number, comments: number): string {
  const parts: string[] = [];
  if (changes) parts.push(`${changes} wording change${changes > 1 ? "s" : ""}`);
  if (comments) parts.push(`${comments} comment${comments > 1 ? "s" : ""}`);
  return parts.join(" and ");
}
