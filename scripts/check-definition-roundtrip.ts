/**
 * Reads a definition produced by get_template_definition() on stdin and
 * checks it is equivalent to the engine sample it was saved from.
 */
import assert from "node:assert/strict";
import { specialPoaSample } from "../src/lib/engine/samples/power-of-attorney";
import { assemble, lintTemplate, validateForm, type TemplateDefinition } from "../src/lib/engine";

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c)).on("end", () => {
  const db = JSON.parse(raw) as TemplateDefinition;
  assert.deepEqual(lintTemplate(db), [], "lint clean after round-trip");
  const norm = (t: TemplateDefinition) => JSON.parse(JSON.stringify({ s: t.sections, f: t.fields, c: t.clauses, l: t.languages, x: t.formalities }));
  const a = norm(db), b = norm(specialPoaSample);
  // numbered defaults are materialised by the database
  b.c.forEach((c: { numbered?: boolean; kind: string }) => { c.numbered ??= c.kind === "clause"; });
  a.f.forEach((f: { validation?: object }) => { if (f.validation && !Object.keys(f.validation).length) delete f.validation; });
  b.f.forEach((f: { required?: boolean; sensitive?: boolean }) => { f.required ??= false; f.sensitive ??= false; });
  assert.deepEqual(a, b, "definition identical after save + load");
  const data = { purpose: "other", duration: "until_revoked", powers_granted: "Collect documents from NADRA office.",
    principal_name: "A B", principal_parent: "C", principal_cnic: "3520212345671", principal_address: "x", principal_mobile: "03001234567",
    attorney_name: "D E", attorney_parent: "F", attorney_cnic: "3520212345672", attorney_address: "y", relationship: "son",
    witnesses: [{ witness_name: "W1", witness_cnic: "3520212345673", witness_address: "z" }, { witness_name: "W2", witness_cnic: "3520212345674", witness_address: "z" }],
    city: "Lahore", province: "punjab", execution_date: "2026-11-01" };
  const v = validateForm(db, data, { today: new Date("2026-11-24") });
  assert.ok(v.ok, JSON.stringify(v.errors));
  assemble(db, v.clean, "ur");
  console.log("PASS definition round-trips through the database unchanged and assembles");
});
