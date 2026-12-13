/** Lawyer review edits: validation, applying wording, locating marks, word diff. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEdits, diffWords, locate, sanitizeWork } from "../src/lib/review/edits";
import type { DocumentBlock } from "../src/lib/engine";

const blocks: DocumentBlock[] = [
  { kind: "title", text: "GENERAL POWER OF ATTORNEY" },
  { kind: "preamble", text: "I, Umar Baig, appoint Ali Raza as my attorney." },
  { kind: "clause", number: 1, text: "To manage my properties." },
  { kind: "clause", number: 2, text: "To appear before offices." },
  { kind: "clause", number: 3, text: "To sign documents." },
];

test("sanitizeWork keeps real changes, drops unchanged and out-of-range edits, cleans marks", () => {
  const r = sanitizeWork(blocks, {
    edits: { "2": "To manage and let my properties.", "3": "To appear before offices." },
    annotations: [{ id: "a1", i: 1, quote: "Ali Raza", start: 22, end: 30, kind: "comment", note: "Add CNIC" }, { i: 99, quote: "x" }, { i: 1, quote: "  " }],
    notes: "Use stamp paper.\u0000",
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(Object.keys(r.work.edits), ["2"], "unchanged paragraph dropped");
  assert.equal(r.work.annotations.length, 1);
  assert.equal(r.work.notes, "Use stamp paper.");
  assert.equal(sanitizeWork(blocks, { edits: { "7": "x" } }).ok, false, "unknown paragraph refused");
  assert.equal(sanitizeWork(blocks, { edits: { "1": "x".repeat(9000) } }).ok, false, "too long refused");
});

test("applyEdits rewrites, removes emptied paragraphs and renumbers clauses", () => {
  const { blocks: out, changes } = applyEdits(blocks, { "2": "To manage and let my properties.", "3": "  " });
  assert.equal(changes.length, 2);
  assert.equal(changes[0].label, "Clause 1");
  assert.equal(out.length, 4, "emptied clause removed");
  assert.deepEqual(out.filter((b) => b.number !== undefined).map((b) => [b.number, b.text]),
    [[1, "To manage and let my properties."], [2, "To sign documents."]]);
  assert.equal(blocks[2].text, "To manage my properties.", "input not mutated");
});

test("locate finds a mark again after the wording around it changed", () => {
  const a = { quote: "Ali Raza", start: 22, end: 30 };
  assert.deepEqual(locate(blocks[1].text, a), [22, 30]);
  assert.deepEqual(locate("I, Umar Baig, hereby appoint Ali Raza.", a), [29, 37]);
  assert.equal(locate("I appoint my brother.", a), null);
});

test("diffWords marks removed and added words", () => {
  const d = diffWords("To manage my properties.", "To manage and let my properties.");
  assert.deepEqual(d.filter((p) => p.type !== "same").map((p) => [p.type, p.text.trim()]), [["ins", "and let"]]);
  const u = diffWords("میں عمر بیگ", "میں عُمر بیگ");
  assert.ok(u.some((p) => p.type === "del" && p.text.includes("عمر")) && u.some((p) => p.type === "ins" && p.text.includes("عُمر")));
});
