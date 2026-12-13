/**
 * Engine tests (acceptance tests 4, 5, 6, 7, 8 at the engine level).
 * Run: npm run test:engine
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assemble, formalityWarnings, lintTemplate, MissingValueError, normalizeCnic, normalizePkMobile,
  validateForm, visibleFields, maskCnic, type FormData,
} from "../src/lib/engine";
import { renderDocx } from "../src/lib/engine/render/docx";
import { renderHtml } from "../src/lib/engine/render/html";
import { PlaywrightPdfEngine, renderPdf } from "../src/lib/engine/render/pdf";
import { generalPoaSample, specialPoaSample } from "../src/lib/engine/samples/power-of-attorney";

const OUT = join(process.cwd(), "test-output");
mkdirSync(OUT, { recursive: true });
const TODAY = new Date("2026-11-24T00:00:00Z");

const baseAnswers: FormData = {
  principal_name: "Ahmed Raza", principal_parent: "Muhammad Raza",
  principal_cnic: "3520212345671", principal_address: "House 12, Street 4, Model Town, Lahore",
  principal_mobile: "0300 1234567",
  attorney_name: "Bilal Raza", attorney_parent: "Muhammad Raza",
  attorney_cnic: "35202-7654321-3", attorney_address: "Flat 3, Gulberg III, Lahore",
  relationship: "brother",
  witnesses: [
    { witness_name: "Usman Ali", witness_cnic: "35201-1111111-1", witness_address: "Johar Town, Lahore" },
    { witness_name: "Sana Khan", witness_cnic: "35201-2222222-2", witness_address: "DHA Phase 5, Lahore" },
  ],
  city: "Lahore", province: "punjab", execution_date: "2026-11-20",
};
const specialAnswers: FormData = {
  ...baseAnswers, purpose: "property",
  property_description: "Plot No. 45, Block C, Sample Housing Scheme, Lahore",
  powers_granted: "To appear before the housing society office and obtain a copy of the allotment file for the above plot.",
  duration: "fixed", end_date: "2027-06-30",
};

test("sample templates pass the builder's static checks", () => {
  assert.deepEqual(lintTemplate(specialPoaSample), []);
  assert.deepEqual(lintTemplate(generalPoaSample), []);
});

test("CNIC and mobile validation/normalisation", () => {
  assert.equal(normalizeCnic("3520212345671"), "35202-1234567-1");
  assert.equal(normalizeCnic("35202-1234567-1"), "35202-1234567-1");
  assert.equal(normalizeCnic("35202-123456-1"), null);
  assert.equal(maskCnic("3520212345671"), "35202-*******-1");
  assert.equal(normalizePkMobile("0300-1234567"), "+923001234567");
  assert.equal(normalizePkMobile("+92 321 7654321"), "+923217654321");
  assert.equal(normalizePkMobile("042-35761234"), null);   // landline is not a mobile
});

test("TEST 4: Special POA shows its own fields", () => {
  const keys = visibleFields(specialPoaSample, "powers", specialAnswers).map((f) => f.key);
  assert.ok(keys.includes("purpose") && keys.includes("powers_granted") && keys.includes("property_description"));
  assert.ok(!keys.includes("bank_details"), "irrelevant bank field hidden");
});

test("TEST 5: variant and answers change fields and clauses", () => {
  const generalKeys = visibleFields(generalPoaSample, "powers", baseAnswers).map((f) => f.key);
  assert.deepEqual(generalKeys, ["excluded_matters"]);

  // Switching purpose to bank swaps the required field
  const bank = { ...specialAnswers, purpose: "bank" };
  const r = validateForm(specialPoaSample, bank, { today: TODAY });
  assert.ok(r.errors.some((e) => e.path === "bank_details"), "bank details now required");
  assert.ok(!("property_description" in r.clean), "stale hidden answer dropped");

  // Fixed duration requires an end date
  const noEnd = validateForm(specialPoaSample, { ...specialAnswers, end_date: "" }, { today: TODAY });
  assert.ok(noEnd.errors.some((e) => e.path === "end_date"));

  // Clauses differ between variants
  const s = assemble(specialPoaSample, validateForm(specialPoaSample, specialAnswers, { today: TODAY }).clean, "en", TODAY);
  const g = assemble(generalPoaSample, validateForm(generalPoaSample, baseAnswers, { today: TODAY }).clean, "en", TODAY);
  assert.ok(s.blocks.some((b) => b.text.includes("Plot No. 45")));
  assert.ok(!g.blocks.some((b) => b.text.includes("Plot No. 45")));
  assert.ok(g.blocks.some((b) => b.text.includes("manage my affairs generally")));
});

test("validation errors are specific, bilingual and path-addressed", () => {
  const bad: FormData = {
    ...specialAnswers, principal_cnic: "12345", principal_mobile: "12",
    execution_date: "2027-01-01",
    witnesses: [{ witness_name: "Only One", witness_cnic: "35201-1111111-1", witness_address: "x" }],
  };
  const r = validateForm(specialPoaSample, bad, { today: TODAY });
  const paths = r.errors.map((e) => e.path);
  assert.ok(paths.includes("principal_cnic"));
  assert.ok(paths.includes("principal_mobile"));
  assert.ok(paths.includes("execution_date"), "future execution date rejected");
  assert.ok(paths.includes("witnesses"), "minimum two witnesses");
  assert.ok(r.errors.every((e) => e.message.en && e.message.ur));
});

test("per-step validation only checks the current step", () => {
  const r = validateForm(specialPoaSample, { principal_name: "A B C" }, { sections: ["principal"], today: TODAY });
  assert.ok(r.errors.every((e) => e.path.startsWith("principal_")));
});

test("TEST 6: assembly fills supplied data, numbers clauses, refuses blanks", () => {
  const clean = validateForm(specialPoaSample, specialAnswers, { today: TODAY }).clean;
  const doc = assemble(specialPoaSample, clean, "en", TODAY);
  const text = doc.blocks.map((b) => b.text).join("\n").replace(/[\u2060\u202A\u202C]/g, "");
  assert.match(text, /Ahmed Raza/);
  assert.match(text, /35202-1234567-1/);          // normalised CNIC
  assert.match(text, /30 June 2027/);              // formatted date
  assert.match(text, /Punjab/);                    // option label, not raw value
  assert.equal(doc.blocks.filter((b) => b.kind === "witness_block").length, 2);
  const numbers = doc.blocks.filter((b) => b.number).map((b) => b.number);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1), "contiguous numbering");
  assert.ok(doc.watermark, "placeholder template is watermarked");

  assert.throws(() => assemble(specialPoaSample, { ...clean, principal_name: "" }, "en"), MissingValueError);
});

test("Urdu assembly uses approved Urdu text (no machine translation)", () => {
  const clean = validateForm(specialPoaSample, specialAnswers, { today: TODAY }).clean;
  const doc = assemble(specialPoaSample, clean, "ur", TODAY);
  assert.equal(doc.dir, "rtl");
  assert.match(doc.title, /خصوصی مختار نامہ/);
  assert.match(doc.blocks.map((b) => b.text).join(" "), /۳۰ جون، ۲۰۲۷|30 جون، 2027/);
  assert.ok(formalityWarnings(specialPoaSample, "ur").length >= 3);
});

test("HTML escapes user input", () => {
  const clean = validateForm(specialPoaSample, { ...specialAnswers, powers_granted: "<script>alert(1)</script> collect documents" }, { today: TODAY }).clean;
  const html = renderHtml(assemble(specialPoaSample, clean, "en", TODAY));
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;"));
});

const unzipEntry = async (buf: Uint8Array, name: string) => {
  const { execFileSync } = await import("node:child_process");
  const p = join(OUT, "_tmp.docx");
  writeFileSync(p, buf);
  return execFileSync("unzip", ["-p", p, name]).toString("utf8");
};

for (const lang of ["en", "ur"] as const) {
  test(`TEST ${lang === "en" ? 7 : 8}: ${lang} DOCX is real, editable text${lang === "ur" ? " with RTL" : ""}`, async () => {
    const clean = validateForm(specialPoaSample, specialAnswers, { today: TODAY }).clean;
    const doc = assemble(specialPoaSample, clean, lang, TODAY);
    const buf = await renderDocx(doc);
    writeFileSync(join(OUT, `special-poa.${lang}.docx`), buf);
    const xml = await unzipEntry(buf, "word/document.xml");
    if (lang === "en") {
      assert.match(xml, /Ahmed Raza/);
    } else {
      assert.match(xml, /خصوصی مختار نامہ/);
      assert.match(xml, /<w:bidi\/>/, "paragraphs are bidirectional");
      assert.match(xml, /<w:rtl\/>/, "runs are right-to-left");
      assert.match(xml, /w:cs="Noto Nastaliq Urdu"/, "complex-script font set");
    }
  });

  test(`TEST ${lang === "en" ? 7 : 8}: ${lang} PDF is text-based`, async (t) => {
    let chromium;
    try { ({ chromium } = await import("playwright")); } catch { t.skip("playwright not installed"); return; }
    const engine = new PlaywrightPdfEngine(chromium as never);
    try {
      const fontPath = process.env.URDU_FONT_PATH;
      const urduFont = fontPath && existsSync(fontPath)
        ? { family: "Noto Nastaliq Urdu", base64: readFileSync(fontPath).toString("base64") }
        : { family: "DejaVu Sans" };  // CI fallback: Naskh-style glyphs
      const clean = validateForm(specialPoaSample, specialAnswers, { today: TODAY }).clean;
      const doc = assemble(specialPoaSample, clean, lang, TODAY);
      const pdf = await renderPdf(doc, engine, { urduFont });
      writeFileSync(join(OUT, `special-poa.${lang}.pdf`), pdf);
      assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");

      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false });
      const d = await task.promise;
      let text = "";
      for (let i = 1; i <= d.numPages; i++) {
        const c = await (await d.getPage(i)).getTextContent();
        text += c.items.map((it) => ("str" in it ? it.str : "")).join(" ");
      }
      if (lang === "en") assert.match(text, /Ahmed Raza/);
      else assert.ok(/[؀-ۿﭐ-﻿]/.test(text), "PDF contains extractable Arabic-script text");
    } finally {
      await engine.close();
    }
  });
}

test("builder sample answers satisfy the template and render in both languages", async () => {
  const { sampleData } = await import("../src/lib/engine/sample-data");
  for (const tpl of [specialPoaSample, generalPoaSample]) {
    const v = validateForm(tpl, sampleData(tpl));
    assert.ok(v.ok, JSON.stringify(v.errors));
    assert.ok(assemble(tpl, v.clean, "en").blocks.length > 5);
    assert.ok(assemble(tpl, v.clean, "ur").blocks.length > 5);
  }
});
