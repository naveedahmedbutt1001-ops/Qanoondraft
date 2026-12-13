/**
 * Word/text template import: a real .docx (built with the docx library, like
 * Word's own output) becomes a template that passes the builder checks,
 * validates sample answers and assembles in both languages.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import { buildFromParagraphs, importTemplateFile, parseDocx, parseText } from "../src/lib/templates/docx-import";
import { assemble, lintTemplate, validateForm, type TemplateDefinition } from "../src/lib/engine";
import { sampleData } from "../src/lib/engine/sample-data";

async function docx(paras: Paragraph[]) {
  const d = new Document({
    numbering: { config: [{ reference: "n", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START }] }] },
    sections: [{ children: paras }],
  });
  return Buffer.from(await Packer.toBuffer(d));
}
const asTpl = (r: ReturnType<typeof buildFromParagraphs>): TemplateDefinition => ({
  versionId: "v", versionNumber: 1, documentName: { en: "Test", ur: "ٹیسٹ" }, variantName: { en: "Standard", ur: "معیاری" },
  jurisdiction: "federal", isPlaceholder: false, formalities: {}, ...r,
});

test("docx: styles, numbering, split runs and placeholders are understood", async () => {
  const buf = await docx([
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("RENT AGREEMENT")] }),
    // Word often splits a placeholder over several runs:
    new Paragraph({ children: [new TextRun("This agreement is made on {{agree"), new TextRun({ text: "ment_date|date}}", bold: true }), new TextRun(" between {{landlord_name}} (CNIC {{landlord_cnic}}) and {{ Tenant Name }}.")] }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Terms")] }),
    new Paragraph({ numbering: { reference: "n", level: 0 }, children: [new TextRun("Monthly rent is Rs. {{monthly_rent|amount}} ({{monthly_rent|words}} rupees).")] }),
    new Paragraph({ numbering: { reference: "n", level: 0 }, children: [new TextRun("Tenant phone: {{tenant_phone}}; email {{tenant_email?}}. Mail merge «Property Address».")] }),
    new Paragraph({ children: [new TextRun("______________ Landlord & Tenant <signatures>")] }),
  ]);
  const paras = parseDocx(buf);
  assert.equal(paras.length, 6);
  assert.equal(paras[0].style, "Title");
  assert.equal(paras[3].numbered, true);
  assert.ok(paras[5].text.includes("& Tenant <signatures>"), "XML entities decoded");

  const r = buildFromParagraphs(paras);
  const kinds = r.clauses.map((c) => c.kind);
  assert.deepEqual(kinds, ["title", "clause", "heading", "clause", "clause", "signature_block"]);
  assert.equal(r.clauses[3].numbered, true);
  const types = Object.fromEntries(r.fields.map((f) => [f.key, f.type]));
  assert.deepEqual(types, {
    agreement_date: "date", landlord_name: "text", landlord_cnic: "cnic", tenant_name: "text",
    monthly_rent: "currency", tenant_phone: "phone", tenant_email: "email", property_address: "textarea",
  });
  assert.equal(r.fields.find((f) => f.key === "tenant_email")!.required, false, "? makes it optional");
  assert.equal(r.fields.find((f) => f.key === "tenant_name")!.label.en, "Tenant Name");
  assert.ok(r.sections.some((s) => s.key === "landlord") && r.sections.some((s) => s.key === "tenant"), "grouped by prefix");
  assert.ok(r.clauses[1].body.en!.includes("{{agreement_date|date}}") && r.clauses[1].body.en!.includes("{{tenant_name}}"));

  const tpl = asTpl(r);
  assert.deepEqual(lintTemplate(tpl), []);
  const data = sampleData(tpl);
  assert.equal(validateForm(tpl, data).ok, true);
  const doc = assemble(tpl, data, "en");
  assert.ok(doc.blocks.every((b) => !b.text.includes("{{")), "no leftover placeholders");
  assert.equal(doc.title, "RENT AGREEMENT");
});

test("English + Urdu files pair paragraph by paragraph", () => {
  const en = parseText("AUTHORITY LETTER\nI, {{principal_name}}, authorise {{agent_name}}.\n1. Valid until {{valid_until|date}}.");
  const ur = parseText("اختیار نامہ\nمیں، {{principal_name}}، {{agent_name}} کو اختیار دیتا ہوں۔\n1. {{valid_until|date}} تک کارآمد۔");
  const r = buildFromParagraphs(en, ur);
  assert.deepEqual(r.languages, ["en", "ur"]);
  const tpl = asTpl(r);
  assert.deepEqual(lintTemplate(tpl), []);
  const doc = assemble(tpl, sampleData(tpl), "ur");
  assert.equal(doc.dir, "rtl");
  assert.ok(doc.blocks.every((b) => !b.text.includes("{{")));

  assert.throws(() => buildFromParagraphs(en, ur.slice(0, 2)), /3 paragraphs but the Urdu file has 2/);
});

test("helpful errors for wrong files", () => {
  assert.throws(() => importTemplateFile("old.doc", Buffer.from("x")), /Save As/);
  assert.throws(() => importTemplateFile("x.pdf", Buffer.from("x")), /\.docx/);
  assert.throws(() => importTemplateFile("fake.docx", Buffer.from("not a zip at all, definitely not")), /doesn't look like a Word/);
  const r = buildFromParagraphs(parseText("Just text with no blanks"));
  assert.ok(r.warnings.some((w) => /No \{\{placeholders\}\}/.test(w)));
});
