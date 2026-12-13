import type { ClauseDef, FieldDef, SectionDef } from "@/lib/engine";
import {
  AFFIDAVIT_BASIS, AFFIDAVIT_FORMALITIES, affidavitClose, affidavitPreamble, affidavitTitle, affidavitTruth, bi,
  deponentFields, deponentSection, executionFields, executionSection, SEED_TAG, type LibraryTemplate,
} from "./common";

export const base = (docSlug: string, en: string, ur: string, descEn: string, descUr: string,
  factsTitle: { en: string; ur: string }, factFields: FieldDef[], facts: ClauseDef[], extraSections: SectionDef[] = []): LibraryTemplate => ({
  docSlug, variantSlug: "standard",
  def: {
    documentName: bi(en, ur), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: descEn, documentDescriptionUr: descUr,
    languages: ["en", "ur"], legalBasis: AFFIDAVIT_BASIS, changeNotes: SEED_TAG, formalities: AFFIDAVIT_FORMALITIES,
    sections: [deponentSection, { key: "facts", title: factsTitle }, ...extraSections, executionSection],
    fields: [...deponentFields(), ...factFields, ...executionFields()],
    clauses: [affidavitTitle(`(${en.replace(/^Affidavit of /, "").toUpperCase()})`, `(${ur.replace(/ کا بیانِ حلفی$/, "")})`),
      affidavitPreamble, ...facts, affidavitTruth, ...affidavitClose],
  },
});

export const purposeField = (section = "facts"): FieldDef => ({
  key: "purpose", section, type: "text", required: true, validation: { minLength: 3, maxLength: 200 },
  label: bi("Purpose — who is this affidavit for?", "مقصد — یہ بیانِ حلفی کس کے لیے ہے؟"),
  placeholder: "e.g. submission to the Passport Office, Lahore",
});
export const purposeClause: ClauseDef = { key: "purpose", kind: "clause", body: {
  en: "That this affidavit is made for the purpose of {{purpose}}, and for any other lawful purpose for which it may be required.",
  ur: "یہ کہ یہ بیانِ حلفی {{purpose}} کی غرض سے، اور کسی بھی دیگر جائز مقصد کے لیے جس کے لیے یہ درکار ہو، دیا جا رہا ہے۔",
} };

/* ---------------- General Affidavit: free statements ---------------- */
const general: LibraryTemplate = {
  docSlug: "general-affidavit", variantSlug: "standard",
  def: {
    documentName: bi("General Affidavit", "عام بیانِ حلفی"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "A sworn statement of facts in your own words, in the standard Pakistani affidavit format.",
    documentDescriptionUr: "اپنے الفاظ میں حقائق کا حلفیہ بیان، پاکستان میں رائج بیانِ حلفی کے فارمیٹ میں۔",
    languages: ["en", "ur"], legalBasis: AFFIDAVIT_BASIS, changeNotes: SEED_TAG, formalities: AFFIDAVIT_FORMALITIES,
    sections: [deponentSection, { key: "statements", title: bi("Your statements", "آپ کے بیانات"),
      description: bi("Write each fact as a separate statement. In the Urdu version, your statements appear as you type them.", "ہر حقیقت الگ بیان کے طور پر لکھیں۔ اردو دستاویز میں آپ کے بیانات اسی طرح شامل ہوں گے جیسے آپ لکھیں گے۔"),
      repeat: { min: 1, max: 12, itemLabel: bi("Statement", "بیان") } }, executionSection],
    fields: [
      ...deponentFields(),
      { key: "statement", section: "statements", type: "textarea", required: true, validation: { minLength: 5, maxLength: 1200 }, label: bi("Statement", "بیان") },
      ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "AFFIDAVIT", ur: "بیانِ حلفی" } },
      affidavitPreamble,
      { key: "statement", kind: "clause", repeatOver: "statements", body: { en: "That {{statement}}", ur: "یہ کہ {{statement}}" } },
      affidavitTruth, ...affidavitClose,
    ],
  },
};

/* ---------------- Single / unmarried status ---------------- */
const single = base("affidavit-single-status", "Affidavit of Single Status", "غیر شادی شدہ حیثیت کا بیانِ حلفی",
  "Declare on oath that you are not married, e.g. for marriage abroad, immigration or official records.",
  "حلفاً اقرار کریں کہ آپ شادی شدہ نہیں، مثلاً بیرونِ ملک نکاح، امیگریشن یا سرکاری ریکارڈ کے لیے۔",
  bi("Your status", "آپ کی حیثیت"),
  [
    { key: "date_of_birth", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of birth", "تاریخِ پیدائش") },
    { key: "status", section: "facts", type: "radio", required: true, label: bi("Your status", "آپ کی حیثیت"), options: [
      { value: "never", label: bi("Never married", "کبھی شادی نہیں ہوئی") },
      { value: "divorced", label: bi("Divorced, not remarried", "طلاق یافتہ، دوبارہ شادی نہیں ہوئی") },
      { value: "widowed", label: bi("Widowed, not remarried", "بیوہ/رنڈوا، دوبارہ شادی نہیں ہوئی") },
    ] },
    { key: "dissolution_details", section: "facts", type: "textarea", label: bi("Details of divorce / death of spouse (date, certificate no.)", "طلاق / شریکِ حیات کی وفات کی تفصیل (تاریخ، سرٹیفکیٹ نمبر)"),
      showWhen: { field: "status", op: "in", value: ["divorced", "widowed"] }, requiredWhen: { field: "status", op: "in", value: ["divorced", "widowed"] } },
    purposeField(),
  ],
  [
    { key: "dob", kind: "clause", body: { en: "That I was born on {{date_of_birth|date}} and am a citizen of Pakistan.", ur: "یہ کہ میری تاریخِ پیدائش {{date_of_birth|date}} ہے اور میں پاکستان کا/کی شہری ہوں۔" } },
    { key: "never", kind: "clause", includeWhen: { field: "status", op: "eq", value: "never" }, body: {
      en: "That I have never been married to anyone, in Pakistan or elsewhere, and I am presently single.",
      ur: "یہ کہ میرا پاکستان یا کسی اور جگہ کبھی کسی سے نکاح نہیں ہوا، اور میں اس وقت غیر شادی شدہ ہوں۔" } },
    { key: "divorced", kind: "clause", includeWhen: { field: "status", op: "eq", value: "divorced" }, body: {
      en: "That my previous marriage was dissolved by divorce ({{dissolution_details}}), that I have not remarried since, and I am presently single.",
      ur: "یہ کہ میرا سابقہ نکاح طلاق کے ذریعے ختم ہو چکا ہے ({{dissolution_details}})، اس کے بعد میں نے دوبارہ نکاح نہیں کیا، اور میں اس وقت غیر شادی شدہ ہوں۔" } },
    { key: "widowed", kind: "clause", includeWhen: { field: "status", op: "eq", value: "widowed" }, body: {
      en: "That my spouse has died ({{dissolution_details}}), that I have not remarried since, and I am presently single.",
      ur: "یہ کہ میرے شریکِ حیات کا انتقال ہو چکا ہے ({{dissolution_details}})، اس کے بعد میں نے دوبارہ نکاح نہیں کیا، اور میں اس وقت غیر شادی شدہ ہوں۔" } },
    purposeClause,
  ]);

/* ---------------- Residence ---------------- */
const residence = base("affidavit-residence", "Affidavit of Residence", "سکونت کا بیانِ حلفی",
  "Declare where you live and since when, e.g. for school admission, domicile or utility connections.",
  "حلفاً بیان کریں کہ آپ کہاں اور کب سے رہائش پذیر ہیں، مثلاً داخلے، ڈومیسائل یا یوٹیلیٹی کنکشن کے لیے۔",
  bi("Your residence", "آپ کی رہائش"),
  [
    { key: "residence_address", section: "facts", type: "textarea", required: true, label: bi("Address you are declaring", "وہ پتہ جس کا اقرار کر رہے ہیں") },
    { key: "residing_since", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Living there since", "کب سے رہائش پذیر ہیں") },
    { key: "residence_basis", section: "facts", type: "select", required: true, label: bi("You live there as", "آپ وہاں بطور رہتے ہیں"), options: [
      { value: "owner", label: bi("owner", "مالک") }, { value: "tenant", label: bi("tenant", "کرایہ دار") },
      { value: "family", label: bi("member of the owner's family", "مالک کے خاندان کا فرد") },
    ] },
    purposeField(),
  ],
  [
    { key: "resides", kind: "clause", body: {
      en: "That I have been residing at {{residence_address}} as {{residence_basis}} continuously since {{residing_since|date}}, and I am residing there at present.",
      ur: "یہ کہ میں {{residing_since|date}} سے مسلسل {{residence_address}} پر بطور {{residence_basis}} رہائش پذیر ہوں اور اس وقت بھی وہیں مقیم ہوں۔" } },
    purposeClause,
  ]);

/* ---------------- Lost documents ---------------- */
const lost = base("affidavit-lost-documents", "Affidavit of Lost Documents", "گمشدہ دستاویزات کا بیانِ حلفی",
  "Declare that a document has been lost, to apply for a duplicate (CNIC, passport, degree, property papers, etc.).",
  "حلفاً بیان کریں کہ دستاویز گم ہو گئی ہے تاکہ اس کی نقل کے لیے درخواست دی جا سکے۔",
  bi("The lost document", "گمشدہ دستاویز"),
  [
    { key: "document_type", section: "facts", type: "select", required: true, label: bi("Document", "دستاویز"), options: [
      { value: "cnic", label: bi("Computerised National Identity Card", "کمپیوٹرائزڈ قومی شناختی کارڈ") },
      { value: "passport", label: bi("passport", "پاسپورٹ") },
      { value: "degree", label: bi("educational certificate / degree", "تعلیمی سند / ڈگری") },
      { value: "property", label: bi("property document", "جائیداد کی دستاویز") },
      { value: "vehicle", label: bi("vehicle registration book", "گاڑی کی رجسٹریشن بک") },
      { value: "other", label: bi("document", "دستاویز") },
    ] },
    { key: "document_details", section: "facts", type: "text", required: true, label: bi("Description and number of the document", "دستاویز کی تفصیل اور نمبر"), placeholder: "e.g. Passport No. AB1234567" },
    { key: "issued_by", section: "facts", type: "text", required: true, label: bi("Issued by", "جاری کنندہ"), placeholder: "e.g. Directorate General of Immigration & Passports" },
    { key: "lost_date", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date lost (approximate)", "گم ہونے کی تاریخ (تقریباً)") },
    { key: "lost_place", section: "facts", type: "text", required: true, label: bi("Where it was lost", "کہاں گم ہوئی") },
    { key: "report_details", section: "facts", type: "text", label: bi("Police report / FIR details (optional)", "پولیس رپورٹ / ایف آئی آر کی تفصیل (اختیاری)") },
    purposeField(),
  ],
  [
    { key: "owner", kind: "clause", body: {
      en: "That I am the lawful holder of {{document_type}} described as {{document_details}}, issued by {{issued_by}}.",
      ur: "یہ کہ میں {{document_type}} جس کی تفصیل {{document_details}} ہے اور جو {{issued_by}} نے جاری کی، کا جائز حامل ہوں۔" } },
    { key: "lost", kind: "clause", body: {
      en: "That the said document was lost on or about {{lost_date|date}} at {{lost_place}}, and despite diligent search it could not be found.",
      ur: "یہ کہ مذکورہ دستاویز تقریباً {{lost_date|date}} کو {{lost_place}} پر گم ہو گئی، اور تلاشِ بسیار کے باوجود نہیں مل سکی۔" } },
    { key: "report", kind: "clause", includeWhen: { field: "report_details", op: "truthy" }, body: {
      en: "That the loss was reported to the police: {{report_details}}.", ur: "یہ کہ گمشدگی کی اطلاع پولیس کو دی گئی: {{report_details}}۔" } },
    { key: "no_misuse", kind: "clause", body: {
      en: "That the said document has not been pledged, sold or handed over to anyone, and if it is found I shall return it to the issuing authority.",
      ur: "یہ کہ مذکورہ دستاویز نہ کسی کے پاس رہن رکھی گئی، نہ فروخت کی گئی اور نہ کسی کے حوالے کی گئی، اور اگر یہ مل گئی تو میں اسے جاری کنندہ ادارے کو واپس کر دوں گا/گی۔" } },
    purposeClause,
  ]);

/* ---------------- Name correction ---------------- */
const nameCorrection = base("affidavit-name-correction", "Affidavit of Name Correction", "نام کی درستگی کا بیانِ حلفی",
  "Declare that two different spellings or versions of a name refer to the same person.",
  "حلفاً بیان کریں کہ نام کی دو مختلف صورتیں ایک ہی شخص کی ہیں۔",
  bi("The names", "نام"),
  [
    { key: "subject", section: "facts", type: "radio", required: true, label: bi("Whose name is being corrected?", "کس کا نام درست ہو رہا ہے؟"), options: [
      { value: "self", label: bi("Mine", "میرا") }, { value: "other", label: bi("My child's / family member's", "میرے بچے / رشتہ دار کا") },
    ] },
    { key: "subject_name", section: "facts", type: "text", label: bi("Name of that person (as correct)", "اس شخص کا (درست) نام"),
      showWhen: { field: "subject", op: "eq", value: "other" }, requiredWhen: { field: "subject", op: "eq", value: "other" } },
    { key: "subject_relation", section: "facts", type: "text", label: bi("Their relation to you", "آپ سے رشتہ"), placeholder: "e.g. son",
      showWhen: { field: "subject", op: "eq", value: "other" }, requiredWhen: { field: "subject", op: "eq", value: "other" } },
    { key: "incorrect_name", section: "facts", type: "text", required: true, label: bi("Name as wrongly written", "غلط لکھا گیا نام") },
    { key: "correct_name", section: "facts", type: "text", required: true, label: bi("Correct name", "درست نام") },
    { key: "wrong_document", section: "facts", type: "text", required: true, label: bi("Document containing the error", "وہ دستاویز جس میں غلطی ہے"), placeholder: "e.g. Matriculation certificate, Roll No. 123456" },
    purposeField(),
  ],
  [
    { key: "self", kind: "clause", includeWhen: { field: "subject", op: "eq", value: "self" }, body: {
      en: "That my correct name is {{correct_name}}, as recorded in my CNIC.", ur: "یہ کہ میرا درست نام {{correct_name}} ہے، جیسا کہ میرے شناختی کارڈ میں درج ہے۔" } },
    { key: "other", kind: "clause", includeWhen: { field: "subject", op: "eq", value: "other" }, body: {
      en: "That {{subject_name}} is my {{subject_relation}}, and the correct name of the said person is {{correct_name}}.",
      ur: "یہ کہ {{subject_name}} میرے/میری {{subject_relation}} ہیں، اور مذکورہ شخص کا درست نام {{correct_name}} ہے۔" } },
    { key: "error", kind: "clause", body: {
      en: "That in {{wrong_document}} the name has been wrongly written as {{incorrect_name}} instead of {{correct_name}}.",
      ur: "یہ کہ {{wrong_document}} میں نام غلطی سے {{correct_name}} کے بجائے {{incorrect_name}} لکھا گیا ہے۔" } },
    { key: "same", kind: "clause", body: {
      en: "That {{incorrect_name}} and {{correct_name}} are the names of one and the same person, and not of two different persons.",
      ur: "یہ کہ {{incorrect_name}} اور {{correct_name}} ایک ہی شخص کے نام ہیں، دو مختلف اشخاص کے نہیں۔" } },
    purposeClause,
  ]);

/* ---------------- No objection ---------------- */
const noObjection = base("affidavit-no-objection", "Affidavit of No Objection", "عدم اعتراض کا بیانِ حلفی",
  "Declare on oath that you have no objection to something, e.g. a family member's travel, admission or a property matter.",
  "حلفاً بیان کریں کہ آپ کو کسی امر پر کوئی اعتراض نہیں، مثلاً خاندان کے فرد کا سفر، داخلہ یا جائیداد کا معاملہ۔",
  bi("The matter", "معاملہ"),
  [
    { key: "beneficiary", section: "facts", type: "text", required: true, label: bi("No objection in favour of (name)", "کس کے حق میں عدم اعتراض (نام)") },
    { key: "beneficiary_relation", section: "facts", type: "text", label: bi("Their relation to you (optional)", "آپ سے رشتہ (اختیاری)") },
    { key: "matter", section: "facts", type: "textarea", required: true, validation: { minLength: 10, maxLength: 800 },
      label: bi("You have no objection to…", "آپ کو اعتراض نہیں کہ…"), placeholder: "e.g. her travelling to the United Kingdom for higher studies" },
    purposeField(),
  ],
  [
    { key: "relation", kind: "clause", includeWhen: { field: "beneficiary_relation", op: "truthy" }, body: {
      en: "That {{beneficiary}} is my {{beneficiary_relation}}.", ur: "یہ کہ {{beneficiary}} میرے/میری {{beneficiary_relation}} ہیں۔" } },
    { key: "noc", kind: "clause", body: {
      en: "That I have no objection whatsoever to {{matter}}, in respect of {{beneficiary}}.",
      ur: "یہ کہ مجھے {{beneficiary}} کے سلسلے میں {{matter}} پر کسی قسم کا کوئی اعتراض نہیں ہے۔" } },
    { key: "free_will", kind: "clause", body: {
      en: "That I am giving this declaration of my own free will, without any pressure or coercion.",
      ur: "یہ کہ میں یہ اقرار اپنی آزاد مرضی سے، بغیر کسی دباؤ یا جبر کے کر رہا/رہی ہوں۔" } },
    purposeClause,
  ]);

export const AFFIDAVITS: LibraryTemplate[] = [general, single, residence, lost, nameCorrection, noObjection];
