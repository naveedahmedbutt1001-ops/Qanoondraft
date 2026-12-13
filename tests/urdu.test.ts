/**
 * Urdu documents: English-letter answers appear in Urdu script, numbers and
 * CNICs stay as typed, the user's corrections win, and English stays English.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { toUrdu } from "../src/lib/urdu/transliterate";
import { assemble, urduCandidates, validateForm, withUrdu, type FormData } from "../src/lib/engine";
import { LIBRARY, asDefinition } from "../src/lib/templates/library";
import { sampleData } from "../src/lib/engine/sample-data";

const strip = (s: string) => s.replace(/[‪-‮⁠]/g, "");

test("transliteration of names, places and addresses", () => {
  const cases: [string, string][] = [
    ["Umar baig", "عمر بیگ"], ["Muhammad Siddique", "محمد صدیق"], ["KALA GUJRAN DISTT JHELUM", "کالا گجراں ضلع جہلم"],
    ["Abdul Rehman Qureshi", "عبدالرحمان قریشی"], ["Ayesha Bibi", "عائشہ بی بی"], ["Chaudhry Sarwar Gondal", "چوہدری سرور گوندل"],
    ["House # 12, Street 4, Lahore", "مکان نمبر 12، گلی 4، لاہور"], ["Sector F-7/2, Islamabad", "سیکٹر F-7/2، اسلام آباد"],
    ["Block B, Gulberg III", "بلاک B، گلبرگ III"],
  ];
  for (const [en, ur] of cases) assert.equal(toUrdu(en), ur, en);
  assert.equal(toUrdu("35202-1234567-1"), "35202-1234567-1", "CNIC untouched");
  assert.equal(toUrdu("ali@example.com"), "ali@example.com", "email untouched");
  assert.equal(toUrdu("عمر بیگ"), "عمر بیگ", "already Urdu");
  // unknown words still come out in Urdu letters
  assert.match(toUrdu("Zarghun Khattak"), /^[؀-ۿ ]+$/);
});

const poa = LIBRARY.find((l) => l.docSlug === "general-power-of-attorney")!;
const tpl = { ...asDefinition(poa), versionId: "v", versionNumber: 1, jurisdiction: "federal" as const };
const base = (): FormData => ({ ...sampleData(tpl), principal_name: "Umar Baig", principal_parent: "Muhammad Siddique",
  principal_cnic: "37301-3603618-8", principal_address: "KALA GUJRAN DISTT JHELUM" });

test("Urdu document uses Urdu script for typed names; English document unchanged", () => {
  const v = validateForm(tpl, base());
  assert.ok(v.ok, JSON.stringify(v.errors));
  const ur = strip(assemble(tpl, v.clean, "ur").blocks.map((b) => b.text).join("\n"));
  assert.ok(ur.includes("عمر بیگ"), "name in Urdu");
  assert.ok(ur.includes("محمد صدیق"), "father's name in Urdu");
  assert.ok(ur.includes("کالا گجراں ضلع جہلم"), "address in Urdu");
  assert.ok(ur.includes("37301-3603618-8"), "CNIC exactly as typed");
  assert.ok(!/Umar|Baig/.test(ur), "no English name left in the Urdu draft");
  const en = assemble(tpl, v.clean, "en").blocks.map((b) => b.text).join("\n");
  assert.ok(en.includes("Umar Baig") && !en.includes("عمر"), "English draft keeps what was typed");
});

test("the user's corrected spelling wins, survives validation, and expires when the English changes", () => {
  let d = withUrdu(base(), "principal_name", "عُمر بیگ", "Umar Baig");
  let v = validateForm(tpl, d);
  assert.ok(strip(assemble(tpl, v.clean, "ur").blocks.map((b) => b.text).join("\n")).includes("عُمر بیگ"));
  const c = urduCandidates(tpl, d).find((x) => x.path === "principal_name")!;
  assert.equal(c.urdu, "عُمر بیگ"); assert.equal(c.edited, true);

  d = { ...d, principal_name: "Ali Raza" };     // user changed the English name afterwards
  v = validateForm(tpl, d);
  const ur = strip(assemble(tpl, v.clean, "ur").blocks.map((b) => b.text).join("\n"));
  assert.ok(ur.includes("علی رضا") && !ur.includes("عُمر"), "old spelling no longer applies");
});

test("repeating sections (witnesses) are converted per item; candidates list them", () => {
  const d = base();
  d.witnesses = [{ ...((d.witnesses as any[])[0] ?? {}), witness_name: "Zeeshan Haider" }, { ...((d.witnesses as any[])[1] ?? {}), witness_name: "Kamran Akmal" }];
  const v = validateForm(tpl, d);
  assert.ok(v.ok, JSON.stringify(v.errors));
  const ur = strip(assemble(tpl, v.clean, "ur").blocks.map((b) => b.text).join("\n"));
  assert.ok(ur.includes("ذیشان حیدر") && ur.includes("کامران اکمل"));
  const paths = urduCandidates(tpl, d).map((c) => c.path);
  assert.ok(paths.includes("witnesses.0.witness_name") && paths.includes("witnesses.1.witness_name"));
  assert.ok(!paths.some((p) => /cnic|mobile/.test(p)), "CNIC/phone never listed");
});
