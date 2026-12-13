import { bi, describe, executionFields, executionSection, person, SEED_TAG, type LibraryTemplate } from "./common";

export const LETTER_BASIS =
  "Contract Act, 1872 (agency, ss. 182 onwards — an authority letter is a limited agency); Stamp Act, 1899 (indemnity bonds and undertakings on stamp paper may attract duty — confirm). Receiving organisations often prescribe their own format; reviewing lawyer to confirm.";

/* ---------------- Authority Letter ---------------- */
const authority: LibraryTemplate = {
  docSlug: "authority-letter", variantSlug: "standard",
  def: {
    documentName: bi("Authority Letter", "اختیار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise someone to act for you in one matter with an organisation, such as collecting documents or submitting an application.",
    documentDescriptionUr: "کسی ادارے کے ساتھ کسی ایک معاملے میں، جیسے دستاویزات وصول کرنا یا درخواست جمع کرانا، کسی کو اپنی جانب سے کام کرنے کا اختیار دیں۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "authoriser", title: bi("You", "آپ") }, { key: "authorised", title: bi("Person you authorise", "مجاز شخص") },
      { key: "matter", title: bi("The matter", "معاملہ") }, executionSection],
    fields: [
      ...person("authoriser", "authoriser", { phone: "optional" }), ...person("authorised", "authorised"),
      { key: "addressee", section: "matter", type: "textarea", required: true, label: bi("Addressed to (organisation and address)", "بنام (ادارہ اور پتہ)"), placeholder: "e.g. The Manager, NADRA Registration Centre, Gulberg, Lahore" },
      { key: "task", section: "matter", type: "select", required: true, label: bi("Purpose", "مقصد"), options: [
        { value: "collect", label: bi("collect documents on my behalf", "میری جانب سے دستاویزات وصول کرنا") },
        { value: "submit", label: bi("submit an application / documents on my behalf", "میری جانب سے درخواست / دستاویزات جمع کرانا") },
        { value: "other", label: bi("act on my behalf in the matter described below", "ذیل میں بیان کردہ معاملے میں میری جانب سے کام کرنا") },
      ] },
      { key: "details", section: "matter", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("Details (which documents / application / matter)", "تفصیل (کون سی دستاویزات / درخواست / معاملہ)"), placeholder: "e.g. my renewed passport, tracking ID 1234567" },
      { key: "valid_until", section: "matter", type: "date", label: bi("Valid until (optional)", "تاریخِ اختتام (اختیاری)"), validation: { notPast: true } },
      ...executionFields(),
    ],
    clauses: [
      { key: "head", kind: "preamble", numbered: false, body: {
        en: "Date: {{execution_date|date}}\n\nTo:\n{{addressee}}", ur: "تاریخ: {{execution_date|date}}\n\nبنام:\n{{addressee}}" } },
      { key: "title", kind: "title", body: { en: "AUTHORITY LETTER", ur: "اختیار نامہ" } },
      { key: "body", kind: "recital", numbered: false, body: {
        en: `I, ${describe("authoriser").en}, hereby authorise ${describe("authorised").en}, to {{task}}: {{details}}.`,
        ur: `میں، ${describe("authoriser").ur}، بذریعہ ہذا ${describe("authorised").ur} کو اختیار دیتا/دیتی ہوں کہ وہ {{task}}: {{details}}۔` } },
      { key: "sign_for_me", kind: "recital", numbered: false, body: {
        en: "The authorised person may sign any acknowledgment or receipt required for this purpose, which shall bind me. Kindly verify the identity of the authorised person from the original CNIC.",
        ur: "مجاز شخص اس مقصد کے لیے درکار کسی بھی رسید یا اقرار پر دستخط کر سکتا ہے، جو مجھ پر لازم ہوگا۔ براہِ کرم مجاز شخص کی شناخت اصل شناختی کارڈ سے تصدیق کر لیں۔" } },
      { key: "valid", kind: "recital", numbered: false, includeWhen: { field: "valid_until", op: "truthy" }, body: {
        en: "This authority is valid until {{valid_until|date}}.", ur: "یہ اختیار {{valid_until|date}} تک مؤثر ہے۔" } },
      { key: "sign", kind: "signature_block", body: {
        en: "______________________\n{{authoriser_name}}\nCNIC: {{authoriser_cnic}}\n\nSpecimen signature of the authorised person:\n______________________\n{{authorised_name}}",
        ur: "______________________\n{{authoriser_name}}\nشناختی کارڈ: {{authoriser_cnic}}\n\nمجاز شخص کے نمونہ دستخط:\n______________________\n{{authorised_name}}" } },
    ],
  },
};

/* ---------------- No Objection Certificate ---------------- */
const noc: LibraryTemplate = {
  docSlug: "no-objection-certificate", variantSlug: "standard",
  def: {
    documentName: bi("No Objection Certificate", "عدم اعتراض سرٹیفکیٹ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Confirm in writing that you have no objection to something, for example an employee travelling or a tenant getting a utility connection.",
    documentDescriptionUr: "تحریری طور پر تصدیق کریں کہ آپ کو کسی امر پر اعتراض نہیں، مثلاً ملازم کا سفر یا کرایہ دار کا یوٹیلیٹی کنکشن۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "issuer", title: bi("You (issuing the NOC)", "آپ (این او سی جاری کنندہ)") }, { key: "matter", title: bi("The NOC", "این او سی") }, executionSection],
    fields: [
      ...person("issuer", "issuer", { phone: "optional" }),
      { key: "issuer_capacity", section: "issuer", type: "text", label: bi("Your capacity (optional)", "آپ کی حیثیت (اختیاری)"), placeholder: "e.g. owner of the property / employer / father" },
      { key: "addressee", section: "matter", type: "text", label: bi("Addressed to (optional)", "بنام (اختیاری)"), placeholder: "To whom it may concern" },
      { key: "beneficiary", section: "matter", type: "text", required: true, label: bi("Issued in favour of", "کس کے حق میں") },
      { key: "matter", section: "matter", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("No objection to…", "کس بات پر اعتراض نہیں"), placeholder: "e.g. obtaining a new electricity connection at House 12, Street 4, Model Town, Lahore" },
      { key: "conditions", section: "matter", type: "textarea", label: bi("Conditions (optional)", "شرائط (اختیاری)") },
      ...executionFields(),
    ],
    clauses: [
      { key: "head", kind: "preamble", numbered: false, body: { en: "Date: {{execution_date|date}}\n\n{{addressee?}}", ur: "تاریخ: {{execution_date|date}}\n\n{{addressee?}}" } },
      { key: "title", kind: "title", body: { en: "NO OBJECTION CERTIFICATE", ur: "عدم اعتراض سرٹیفکیٹ" } },
      { key: "body", kind: "recital", numbered: false, body: {
        en: `I, ${describe("issuer").en}, hereby certify that I have no objection to {{matter}}, in favour of {{beneficiary}}.`,
        ur: `میں، ${describe("issuer").ur}، بذریعہ ہذا تصدیق کرتا/کرتی ہوں کہ مجھے {{beneficiary}} کے حق میں {{matter}} پر کوئی اعتراض نہیں۔` } },
      { key: "capacity", kind: "recital", numbered: false, includeWhen: { field: "issuer_capacity", op: "truthy" }, body: {
        en: "I issue this certificate in my capacity as {{issuer_capacity}}.", ur: "میں یہ سرٹیفکیٹ بحیثیت {{issuer_capacity}} جاری کر رہا/رہی ہوں۔" } },
      { key: "conditions", kind: "recital", numbered: false, includeWhen: { field: "conditions", op: "truthy" }, body: {
        en: "This certificate is subject to the following conditions: {{conditions}}", ur: "یہ سرٹیفکیٹ درج ذیل شرائط کے تابع ہے: {{conditions}}" } },
      { key: "sign", kind: "signature_block", body: {
        en: "______________________\n{{issuer_name}}\nCNIC: {{issuer_cnic}}", ur: "______________________\n{{issuer_name}}\nشناختی کارڈ: {{issuer_cnic}}" } },
    ],
  },
};

/* ---------------- Undertaking ---------------- */
const undertaking: LibraryTemplate = {
  docSlug: "undertaking-letter", variantSlug: "standard",
  def: {
    documentName: bi("Undertaking Letter", "اقرار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "A written promise to an organisation or person, such as to submit documents later or to follow certain conditions.",
    documentDescriptionUr: "کسی ادارے یا شخص سے تحریری وعدہ، مثلاً بعد میں دستاویزات جمع کرانا یا کچھ شرائط کی پابندی۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { stampPaper: true, lawyerReview: true },
    sections: [{ key: "undertaker", title: bi("You", "آپ") },
      { key: "items", title: bi("What you undertake", "آپ کا اقرار"), repeat: { min: 1, max: 10, itemLabel: bi("Undertaking", "اقرار") } }, executionSection],
    fields: [
      ...person("undertaker", "undertaker", { phone: "optional" }),
      { key: "addressee", section: "undertaker", type: "text", required: true, label: bi("Given to (organisation or person)", "کس کو دیا جا رہا ہے (ادارہ یا شخص)") },
      { key: "item", section: "items", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("I undertake that…", "میں اقرار کرتا/کرتی ہوں کہ…") },
      ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "UNDERTAKING", ur: "اقرار نامہ" } },
      { key: "preamble", kind: "preamble", numbered: false, body: {
        en: `To: {{addressee}}\n\nI, ${describe("undertaker").en}, do hereby undertake as follows:`,
        ur: `بنام: {{addressee}}\n\nمیں، ${describe("undertaker").ur}، بذریعہ ہذا درج ذیل اقرار کرتا/کرتی ہوں:` } },
      { key: "item", kind: "clause", repeatOver: "items", body: { en: "That {{item}}", ur: "یہ کہ {{item}}" } },
      { key: "breach", kind: "clause", body: {
        en: "That I understand that if I fail to honour this undertaking, {{addressee}} may take such action against me as is permissible under law.",
        ur: "یہ کہ میں سمجھتا/سمجھتی ہوں کہ اگر میں اس اقرار کی پاسداری نہ کروں تو {{addressee}} میرے خلاف قانون کے مطابق کارروائی کر سکتا ہے۔" } },
      { key: "sign", kind: "signature_block", body: {
        en: "Signed at {{city}}, {{province}} on {{execution_date|date}}.\n\n______________________\n{{undertaker_name}}\nCNIC: {{undertaker_cnic}}",
        ur: "مقام {{city}}، {{province}}، بتاریخ {{execution_date|date}} دستخط کیے گئے۔\n\n______________________\n{{undertaker_name}}\nشناختی کارڈ: {{undertaker_cnic}}" } },
    ],
  },
};

export const AUTHORIZATIONS: LibraryTemplate[] = [authority, noc, undertaking];
