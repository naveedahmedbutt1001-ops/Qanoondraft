/** Every published library template, read back from the database, matches its source and assembles. */
import assert from "node:assert/strict";
import { LIBRARY, asDefinition } from "../src/lib/templates/library";
import { assemble, lintTemplate, validateForm, type TemplateDefinition } from "../src/lib/engine";
import { sampleData } from "../src/lib/engine/sample-data";

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c)).on("end", () => {
  const defs = JSON.parse(raw) as (TemplateDefinition & { documentSlug: string })[];
  assert.equal(defs.length, LIBRARY.length);
  for (const db of defs) {
    const src = asDefinition(LIBRARY.find((t) => t.docSlug === db.documentSlug)!);
    assert.equal(db.reviewBasis, "user_lawyer", db.documentSlug);
    assert.deepEqual(lintTemplate(db), [], db.documentSlug);
    assert.equal(db.fields.length, src.fields.length, `${db.documentSlug} fields`);
    assert.equal(db.clauses.length, src.clauses.length, `${db.documentSlug} clauses`);
    db.clauses.forEach((c, i) => assert.deepEqual(c.body, src.clauses[i].body, `${db.documentSlug}.${c.key} text unchanged`));
    const v = validateForm(db, sampleData(db), { today: new Date("2026-11-25") });
    assert.ok(v.ok, `${db.documentSlug}: ${JSON.stringify(v.errors)}`);
    assemble(db, v.clean, "en"); assemble(db, v.clean, "ur");
  }
  console.log(`PASS ${defs.length} library templates round-trip through the database unchanged and assemble`);
});
