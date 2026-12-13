/**
 * Building blocks for the drafted template library.
 *
 * STATUS OF THIS CONTENT: drafted by the platform as a drafting aid
 * (review_basis = "user_lawyer"). It has NOT been reviewed by a lawyer on the
 * platform's behalf. Every generated document says so, and users are prompted
 * to send it to their own advocate before signing. Statutory references are
 * kept to well-established provisions and listed in `legalBasis` for the
 * reviewing lawyer to verify.
 */
import type { Bilingual, ClauseDef, FieldDef, FieldOption, Formalities, SectionDef, TemplateDefinition } from "@/lib/engine";

export const bi = (en: string, ur: string): Bilingual => ({ en, ur });
export const SEED_TAG = "seed:2026-11-25-v2";

export type LibraryTemplate = {
  docSlug: string;
  variantSlug: string;
  def: Omit<TemplateDefinition, "versionId" | "versionNumber" | "jurisdiction" | "isPlaceholder" | "reviewBasis"> & {
    legalBasis: string;
    /** Seed tag; a template whose live version has the same tag is not republished. */
    changeNotes: string;
    documentDescriptionEn?: string;
    documentDescriptionUr?: string;
    variantDescriptionEn?: string;
    variantDescriptionUr?: string;
  };
};

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

export const RELATION: FieldOption[] = [
  { value: "son_of", label: bi("son of", "ولد") },
  { value: "daughter_of", label: bi("daughter of", "دختر") },
  { value: "wife_of", label: bi("wife of", "زوجہ") },
];

export const PROVINCES: FieldOption[] = [
  { value: "punjab", label: bi("Punjab", "پنجاب") },
  { value: "sindh", label: bi("Sindh", "سندھ") },
  { value: "kpk", label: bi("Khyber Pakhtunkhwa", "خیبر پختونخوا") },
  { value: "balochistan", label: bi("Balochistan", "بلوچستان") },
  { value: "ict", label: bi("Islamabad Capital Territory", "اسلام آباد وفاقی دارالحکومت") },
  { value: "ajk", label: bi("Azad Jammu and Kashmir", "آزاد جموں و کشمیر") },
  { value: "gb", label: bi("Gilgit-Baltistan", "گلگت بلتستان") },
];

export const PROPERTY_TYPES: FieldOption[] = [
  { value: "house", label: bi("house", "مکان") },
  { value: "flat", label: bi("flat / apartment", "فلیٹ / اپارٹمنٹ") },
  { value: "plot", label: bi("plot", "پلاٹ") },
  { value: "shop", label: bi("shop", "دکان") },
  { value: "office", label: bi("office", "دفتر") },
  { value: "agricultural_land", label: bi("agricultural land", "زرعی اراضی") },
  { value: "other", label: bi("property", "جائیداد") },
];

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

type PersonOpts = { phone?: "required" | "optional"; occupation?: boolean; labels?: { name?: Bilingual } };

/** name, relation (s/o, d/o, w/o), father's/husband's name, CNIC, address [, phone, occupation] */
export function person(prefix: string, section: string, opts: PersonOpts = {}): FieldDef[] {
  const f: FieldDef[] = [
    { key: `${prefix}_name`, section, type: "text", required: true, label: opts.labels?.name ?? bi("Full name", "پورا نام"), validation: { minLength: 3, maxLength: 120 } },
    { key: `${prefix}_relation`, section, type: "select", required: true, label: bi("Relation", "رشتہ"), options: RELATION },
    { key: `${prefix}_parent`, section, type: "text", required: true, label: bi("Father's / husband's name", "والد / شوہر کا نام"), validation: { minLength: 3, maxLength: 120 } },
    { key: `${prefix}_cnic`, section, type: "cnic", required: true, sensitive: true, label: bi("CNIC number", "شناختی کارڈ نمبر") },
    { key: `${prefix}_address`, section, type: "textarea", required: true, label: bi("Residential address", "رہائشی پتہ"), validation: { minLength: 8, maxLength: 300 } },
  ];
  if (opts.occupation) f.push({ key: `${prefix}_occupation`, section, type: "text", label: bi("Occupation (optional)", "پیشہ (اختیاری)") });
  if (opts.phone) f.push({ key: `${prefix}_mobile`, section, type: "phone", required: opts.phone === "required", label: bi(opts.phone === "required" ? "Mobile number" : "Mobile number (optional)", opts.phone === "required" ? "موبائل نمبر" : "موبائل نمبر (اختیاری)") });
  return f;
}

/** "Ahmed Raza, son of Muhammad Raza, holding CNIC No. …, resident of …" */
export const describe = (p: string): Bilingual => ({
  en: `{{${p}_name}}, {{${p}_relation}} {{${p}_parent}}, holding CNIC No. {{${p}_cnic}}, resident of {{${p}_address}}`,
  ur: `{{${p}_name}} {{${p}_relation}} {{${p}_parent}}، حامل شناختی کارڈ نمبر {{${p}_cnic}}، ساکن {{${p}_address}}`,
});

/* ------------------------------------------------------------------ */
/* Witnesses and execution                                             */
/* ------------------------------------------------------------------ */

export const witnessSection = (min = 2): SectionDef => ({
  key: "witnesses", title: bi("Witnesses", "گواہان"),
  description: bi("Witnesses must be adults who see the document being signed.", "گواہ بالغ ہوں اور دستخط ہوتے وقت موجود ہوں۔"),
  repeat: { min, max: 4, itemLabel: bi("Witness", "گواہ") },
});
export const witnessFields: FieldDef[] = [
  { key: "witness_name", section: "witnesses", type: "text", required: true, label: bi("Name", "نام") },
  { key: "witness_cnic", section: "witnesses", type: "cnic", required: true, sensitive: true, label: bi("CNIC", "شناختی کارڈ") },
  { key: "witness_address", section: "witnesses", type: "text", required: true, label: bi("Address", "پتہ") },
];
export const witnessClause: ClauseDef = {
  key: "witness", kind: "witness_block", repeatOver: "witnesses", body: {
    en: "WITNESS NO. {{$index}}\n\nSignature: ______________________\nName: {{witness_name}}\nCNIC: {{witness_cnic}}\nAddress: {{witness_address}}",
    ur: "گواہ نمبر {{$index}}\n\nدستخط: ______________________\nنام: {{witness_name}}\nشناختی کارڈ: {{witness_cnic}}\nپتہ: {{witness_address}}",
  },
};

export const executionSection: SectionDef = { key: "execution", title: bi("Place and date", "مقام اور تاریخ") };
export const executionFields = (opts: { allowFuture?: boolean } = {}): FieldDef[] => [
  { key: "city", section: "execution", type: "text", required: true, label: bi("City", "شہر") },
  { key: "province", section: "execution", type: "select", required: true, label: bi("Province / territory", "صوبہ / علاقہ"), options: PROVINCES },
  { key: "execution_date", section: "execution", type: "date", required: true, validation: opts.allowFuture ? {} : { notFuture: true }, label: bi("Date of signing", "تاریخِ دستخط") },
];

/* ------------------------------------------------------------------ */
/* Affidavits                                                          */
/* ------------------------------------------------------------------ */

export const affidavitTitle = (en: string, ur: string): ClauseDef => ({
  key: "title", kind: "title", body: { en: `AFFIDAVIT\n${en}`, ur: `بیانِ حلفی\n${ur}` },
});
export const affidavitPreamble: ClauseDef = {
  key: "preamble", kind: "preamble", numbered: false, body: {
    en: `I, ${describe("deponent").en}, do hereby solemnly affirm and declare on oath as under:`,
    ur: `میں، ${describe("deponent").ur}، بذریعہ ہذا حلفاً اقرار کرتا/کرتی ہوں اور بیان کرتا/کرتی ہوں کہ:`,
  },
};
export const affidavitTruth: ClauseDef = {
  key: "truth", kind: "clause", body: {
    en: "That the facts stated above are true and correct, and I make this affidavit knowing that a false statement on oath may expose me to legal consequences.",
    ur: "یہ کہ مندرجہ بالا حقائق سچ اور درست ہیں، اور میں یہ بیانِ حلفی اس علم کے ساتھ دے رہا/رہی ہوں کہ حلف پر غلط بیانی کے قانونی نتائج ہو سکتے ہیں۔",
  },
};
export const affidavitClose: ClauseDef[] = [
  { key: "deponent_sign", kind: "signature_block", body: {
    en: "______________________\nDEPONENT\n{{deponent_name}}\nCNIC: {{deponent_cnic}}",
    ur: "______________________\nحلف کنندہ\n{{deponent_name}}\nشناختی کارڈ: {{deponent_cnic}}",
  } },
  { key: "verification", kind: "recital", numbered: false, body: {
    en: "VERIFICATION\n\nVerified on oath at {{city}} on {{execution_date|date}} that the contents of the above affidavit are true and correct to the best of my knowledge and belief and that nothing has been concealed therein.\n\n______________________\nDEPONENT",
    ur: "تصدیق\n\nحلفاً تصدیق کی جاتی ہے بمقام {{city}} بتاریخ {{execution_date|date}} کہ مندرجہ بالا بیانِ حلفی کے مندرجات میرے بہترین علم و یقین کے مطابق سچ اور درست ہیں اور اس میں کوئی بات پوشیدہ نہیں رکھی گئی۔\n\n______________________\nحلف کنندہ",
  } },
];
export const deponentSection: SectionDef = { key: "deponent", title: bi("Your details (deponent)", "آپ کی تفصیلات (حلف کنندہ)") };
export const deponentFields = (): FieldDef[] => person("deponent", "deponent", { occupation: false });

export const AFFIDAVIT_FORMALITIES: Formalities = { stampPaper: true, attestation: true, lawyerReview: true };
export const AFFIDAVIT_BASIS =
  "Affidavit sworn before an Oath Commissioner or Notary Public. Stamp duty under the Stamp Act, 1899 as amended by the relevant province — confirm current value. Reviewing lawyer: confirm the receiving authority's prescribed format (e.g. NADRA, Passport Office, Board, embassy), which may differ.";

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export const yesNo = (key: string, section: string, label: Bilingual, help?: Bilingual): FieldDef =>
  ({ key, section, type: "checkbox", label, help });

export const amount = (key: string, section: string, label: Bilingual, required = true): FieldDef =>
  ({ key, section, type: "currency", required, label, validation: { min: 1, max: 10_000_000_000 } });

/** "Rs. 150,000/- (Rupees One Lakh Fifty Thousand only)" / "روپے 150,000/-" */
export const rs = (key: string): Bilingual => ({ en: `Rs. {{${key}|amount}}/- ({{${key}|words}})`, ur: `مبلغ {{${key}|amount}}/- روپے` });

/* ------------------------------------------------------------------ */
/* Two-party deed builder: parties, preamble, testimonium, signatures   */
/* ------------------------------------------------------------------ */

export type PartySpec = { key: string; en: string; ur: string };

export function twoPartyDeed(o: {
  docSlug: string; name: Bilingual; desc: Bilingual; basis: string; formalities: Formalities;
  first: PartySpec; second: PartySpec; middleSections: SectionDef[]; fields: FieldDef[]; clauses: ClauseDef[];
  witnesses?: boolean; variantName?: Bilingual;
}): LibraryTemplate {
  const { first: A, second: B } = o;
  const withWitnesses = o.witnesses !== false;
  return {
    docSlug: o.docSlug, variantSlug: "standard",
    def: {
      documentName: o.name, variantName: o.variantName ?? bi("Standard", "معیاری"),
      documentDescriptionEn: o.desc.en, documentDescriptionUr: o.desc.ur,
      languages: ["en", "ur"], legalBasis: o.basis, changeNotes: SEED_TAG, formalities: o.formalities,
      sections: [{ key: A.key, title: bi(A.en, A.ur) }, { key: B.key, title: bi(B.en, B.ur) }, ...o.middleSections,
        ...(withWitnesses ? [witnessSection()] : []), executionSection],
      fields: [...person(A.key, A.key, { phone: "optional" }), ...person(B.key, B.key, { phone: "optional" }), ...o.fields,
        ...(withWitnesses ? witnessFields : []), ...executionFields()],
      clauses: [
        { key: "title", kind: "title", body: { en: o.name.en.toUpperCase(), ur: o.name.ur } },
        { key: "parties", kind: "preamble", numbered: false, body: {
          en: `This ${o.name.en} is made at {{city}} on {{execution_date|date}} BETWEEN ${describe(A.key).en} (hereinafter called the "${A.en}") AND ${describe(B.key).en} (hereinafter called the "${B.en}").`,
          ur: `یہ ${o.name.ur} بمقام {{city}} بتاریخ {{execution_date|date}} ${describe(A.key).ur} (جسے آئندہ "${A.ur}" کہا جائے گا) اور ${describe(B.key).ur} (جسے آئندہ "${B.ur}" کہا جائے گا) کے درمیان تحریر کیا گیا۔`,
        } },
        ...o.clauses,
        { key: "testimonium", kind: "recital", numbered: false, body: {
          en: `IN WITNESS WHEREOF the parties have signed this ${o.name.en} at {{city}}, {{province}} on the date first written above${withWitnesses ? ", in the presence of the following witnesses" : ""}.`,
          ur: `جس کے ثبوت میں فریقین نے یہ ${o.name.ur} بمقام {{city}}، {{province}} مذکورہ بالا تاریخ کو${withWitnesses ? " درج ذیل گواہان کی موجودگی میں" : ""} دستخط کیا۔`,
        } },
        { key: "signatures", kind: "signature_block", body: {
          en: `______________________\n${A.en.toUpperCase()}\n{{${A.key}_name}}\nCNIC: {{${A.key}_cnic}}\n\n______________________\n${B.en.toUpperCase()}\n{{${B.key}_name}}\nCNIC: {{${B.key}_cnic}}`,
          ur: `______________________\n${A.ur}\n{{${A.key}_name}}\nشناختی کارڈ: {{${A.key}_cnic}}\n\n______________________\n${B.ur}\n{{${B.key}_name}}\nشناختی کارڈ: {{${B.key}_cnic}}`,
        } },
        ...(withWitnesses ? [witnessClause] : []),
      ],
    },
  };
}

/** Numbered clause shorthand. */
export const cl = (key: string, en: string, ur: string, includeWhen?: ClauseDef["includeWhen"]): ClauseDef => ({ key, kind: "clause", includeWhen, body: { en, ur } });
