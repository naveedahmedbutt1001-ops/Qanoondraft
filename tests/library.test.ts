/**
 * Every drafted template must be structurally sound in BOTH languages.
 * Run: npm run test:library
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { LIBRARY, asDefinition } from "../src/lib/templates/library";
import { INITIAL_CATALOGUE } from "../src/lib/catalog/initial-catalogue";
import { assemble, lintTemplate, validateForm, visibleSections } from "../src/lib/engine";
import { sampleData } from "../src/lib/engine/sample-data";
import { renderDocx } from "../src/lib/engine/render/docx";

const slugs = new Set(INITIAL_CATALOGUE.flatMap((c) => c.docs.map((d) => d.slug)));
mkdirSync("test-output/library", { recursive: true });

test("library has unique documents that all exist in the catalogue", () => {
  const seen = new Set<string>();
  for (const t of LIBRARY) {
    assert.ok(slugs.has(t.docSlug), `unknown catalogue slug ${t.docSlug}`);
    assert.ok(!seen.has(`${t.docSlug}/${t.variantSlug}`), `duplicate ${t.docSlug}`);
    seen.add(`${t.docSlug}/${t.variantSlug}`);
  }
  const missing = [...slugs].filter((s) => !seen.has(`${s}/standard`));
  assert.deepEqual(missing, [], "every catalogue document has a template");
  assert.equal(LIBRARY.length, slugs.size);
});

for (const t of LIBRARY) {
  test(`${t.docSlug}: complete, bilingual, renders`, async () => {
    const tpl = asDefinition(t);
    assert.deepEqual(lintTemplate(tpl), [], "builder checks");
    for (const f of tpl.fields) {
      assert.ok(f.label.en && f.label.ur, `${f.key} label in both languages`);
      f.options?.forEach((o) => assert.ok(o.label.en && o.label.ur, `${f.key}.${o.value} option label`));
    }
    tpl.sections.forEach((s) => assert.ok(s.title.en && s.title.ur, `section ${s.key} title`));
    assert.ok(t.def.legalBasis.length > 40, "legal basis notes for the reviewing lawyer");
    assert.ok(t.def.documentDescriptionEn && t.def.documentDescriptionUr, "library descriptions");

    // Fill every visible field with sample answers, then flip each select/radio/checkbox to exercise every branch.
    const variants = [sampleData(tpl)];
    for (const f of tpl.fields) {
      if ((f.type === "select" || f.type === "radio") && f.options) {
        for (const o of f.options.slice(1)) variants.push(sampleData(tpl, { [f.key]: o.value }));
      }
      if (f.type === "checkbox") variants.push(sampleData(tpl, { [f.key]: false }));
    }
    for (const data of variants) {
      const v = validateForm(tpl, data, { today: new Date("2026-11-25") });
      assert.ok(v.ok, `${t.docSlug} sample answers invalid: ${JSON.stringify(v.errors.map((e) => e.path))}`);
      for (const lang of ["en", "ur"] as const) {
        const doc = assemble(tpl, v.clean, lang);
        const text = doc.blocks.map((b) => b.text).join("\n");
        assert.ok(!/\{\{|\}\}/.test(text), `${lang}: unreplaced placeholder`);
        assert.ok(!/undefined|null|NaN|\[object/.test(text), `${lang}: junk value`);
        assert.ok(doc.blocks.some((b) => b.kind === "title"), "has a title");
        assert.ok(doc.blocks.some((b) => b.kind === "signature_block"), "has a signature block");
        assert.match(doc.footerNote, lang === "en" ? /NOT reviewed by a lawyer/ : /وکیل/);
        if (lang === "ur") assert.ok(/[؀-ۿ]/.test(doc.title), "Urdu title");
      }
    }
    assert.ok(visibleSections(tpl, variants[0]).length >= 2);
    const urDoc = assemble(tpl, validateForm(tpl, variants[0]).clean, "ur");
    const docx = await renderDocx(urDoc);
    assert.ok(docx.byteLength > 5000);
    writeFileSync(`test-output/library/${t.docSlug}.ur.docx`, docx);
  });
}
