import type { ClauseDef, FieldDef, SectionDef } from "@/lib/engine";
import { amount, bi, executionFields, executionSection, rs, SEED_TAG, type LibraryTemplate } from "./common";

export const NOTICE_BASIS =
  "Contract Act, 1872 (ss. 73–74, compensation for breach); Code of Civil Procedure, 1908 (Order XXXVII summary procedure for suits on negotiable instruments; s. 34 interest/costs); Negotiable Instruments Act, 1881; Pakistan Penal Code, 1860, s. 489-F (dishonestly issuing a cheque). A legal notice is not mandatory for every civil claim but is usual practice and evidences demand. Reviewing lawyer: tailor demands, limitation periods (Limitation Act, 1908) and delivery method (registered post A.D. / courier with proof of delivery).";

/** Shared sender / recipient / advocate structure. */
export const sections = (detailsTitle = bi("Details of the claim", "دعویٰ کی تفصیل")): SectionDef[] => [
  { key: "sender", title: bi("You (sender)", "آپ (بھیجنے والا)") },
  { key: "recipient", title: bi("Recipient", "وصول کنندہ") },
  { key: "details", title: detailsTitle },
  { key: "advocate", title: bi("Sent through an advocate? (optional)", "وکیل کے ذریعے؟ (اختیاری)") },
  executionSection,
];
export const partyFields: FieldDef[] = [
  { key: "sender_name", section: "sender", type: "text", required: true, label: bi("Your name / business name", "آپ کا نام / کاروبار کا نام") },
  { key: "sender_address", section: "sender", type: "textarea", required: true, label: bi("Your address", "آپ کا پتہ") },
  { key: "sender_cnic", section: "sender", type: "cnic", sensitive: true, label: bi("Your CNIC (optional)", "آپ کا شناختی کارڈ (اختیاری)") },
  { key: "recipient_name", section: "recipient", type: "text", required: true, label: bi("Recipient's name / business name", "وصول کنندہ کا نام / کاروبار") },
  { key: "recipient_address", section: "recipient", type: "textarea", required: true, label: bi("Recipient's address", "وصول کنندہ کا پتہ") },
  { key: "via_advocate", section: "advocate", type: "checkbox", label: bi("This notice is being sent through my advocate", "یہ نوٹس میرے وکیل کے ذریعے بھیجا جا رہا ہے") },
  { key: "advocate_name", section: "advocate", type: "text", label: bi("Advocate's name", "وکیل کا نام"), showWhen: { field: "via_advocate", op: "truthy" }, requiredWhen: { field: "via_advocate", op: "truthy" } },
  { key: "advocate_address", section: "advocate", type: "textarea", label: bi("Advocate's office address", "وکیل کے دفتر کا پتہ"), showWhen: { field: "via_advocate", op: "truthy" }, requiredWhen: { field: "via_advocate", op: "truthy" } },
  { key: "days_to_comply", section: "details", type: "number", required: true, validation: { min: 7, max: 60 }, label: bi("Days given to comply", "تعمیل کے لیے دیے گئے دن"), placeholder: "15" },
  ...executionFields(),
];

export const header = (titleEn: string, titleUr: string): ClauseDef[] => [
  { key: "title", kind: "title", body: { en: `LEGAL NOTICE\n${titleEn}`, ur: `قانونی نوٹس\n${titleUr}` } },
  { key: "address", kind: "preamble", numbered: false, body: {
    en: "Date: {{execution_date|date}}\nBy registered post A.D. / courier\n\nTo:\n{{recipient_name}}\n{{recipient_address}}",
    ur: "تاریخ: {{execution_date|date}}\nبذریعہ رجسٹرڈ ڈاک اے ڈی / کوریئر\n\nبنام:\n{{recipient_name}}\n{{recipient_address}}" } },
  { key: "via_adv", kind: "recital", numbered: false, includeWhen: { field: "via_advocate", op: "truthy" }, body: {
    en: "Under instructions from and on behalf of my client, {{sender_name}}, of {{sender_address}} (hereinafter \"my client\"), I serve upon you the following legal notice:",
    ur: "اپنے مؤکل {{sender_name}}، ساکن {{sender_address}} (جسے آئندہ \"میرا مؤکل\" کہا جائے گا) کی ہدایت پر اور ان کی جانب سے، میں آپ کو درج ذیل قانونی نوٹس دیتا/دیتی ہوں:" } },
  { key: "direct", kind: "recital", numbered: false, includeWhen: { field: "via_advocate", op: "falsy" }, body: {
    en: "I, {{sender_name}}, of {{sender_address}}, serve upon you the following legal notice:",
    ur: "میں، {{sender_name}} ساکن {{sender_address}}، آپ کو درج ذیل قانونی نوٹس دیتا/دیتی ہوں:" } },
];

export const footer = (subject: { en: string; ur: string }): ClauseDef[] => [
  { key: "consequence", kind: "clause", body: {
    en: `TAKE NOTICE that if you fail to ${subject.en} within {{days_to_comply}} days of receiving this notice, legal proceedings will be initiated against you before the competent forum, without further notice, entirely at your risk as to costs and consequences.`,
    ur: `مطلع رہیں کہ اگر آپ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر ${subject.ur}، تو مزید کسی نوٹس کے بغیر مجاز فورم پر آپ کے خلاف قانونی کارروائی شروع کی جائے گی، جس کے تمام اخراجات اور نتائج کی ذمہ داری آپ پر ہوگی۔` } },
  { key: "copy", kind: "clause", numbered: false, body: {
    en: "A copy of this notice has been retained for record and further action.", ur: "اس نوٹس کی ایک نقل ریکارڈ اور آئندہ کارروائی کے لیے محفوظ رکھی گئی ہے۔" } },
  { key: "sign_adv", kind: "signature_block", includeWhen: { field: "via_advocate", op: "truthy" }, body: {
    en: "______________________\n{{advocate_name}}\nAdvocate\n{{advocate_address}}", ur: "______________________\n{{advocate_name}}\nایڈووکیٹ\n{{advocate_address}}" } },
  { key: "sign_self", kind: "signature_block", includeWhen: { field: "via_advocate", op: "falsy" }, body: {
    en: "______________________\n{{sender_name}}", ur: "______________________\n{{sender_name}}" } },
];

export const common = (docSlug: string, name: { en: string; ur: string }, desc: [string, string]) => ({
  docSlug, variantSlug: "standard",
  base: {
    documentName: bi(name.en, name.ur), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: desc[0], documentDescriptionUr: desc[1],
    languages: ["en", "ur"] as ("en" | "ur")[], legalBasis: NOTICE_BASIS, changeNotes: SEED_TAG,
    formalities: { lawyerReview: true },
  },
});

/* ---------------- Recovery of money ---------------- */
const recovery = (() => {
  const c = common("notice-recovery-of-money", { en: "Legal Notice for Recovery of Money", ur: "وصولیٔ رقم کا قانونی نوٹس" },
    ["Formally demand repayment of money owed to you before going to court.", "عدالت جانے سے پہلے واجب الادا رقم کی واپسی کا باقاعدہ مطالبہ کریں۔"]);
  return { docSlug: c.docSlug, variantSlug: c.variantSlug, def: { ...c.base,
    sections: sections(),
    fields: [
      ...partyFields,
      amount("amount_due", "details", bi("Amount owed (PKR)", "واجب الادا رقم (روپے)")),
      { key: "basis", section: "details", type: "textarea", required: true, validation: { minLength: 15, maxLength: 1500 },
        label: bi("How the money became owed", "رقم کس وجہ سے واجب الادا ہوئی"), placeholder: "e.g. On 10 March 2026 I lent you Rs. 500,000 to be repaid by 10 June 2026, which you acknowledged in writing." },
      { key: "previous_demands", section: "details", type: "textarea", label: bi("Earlier requests for payment (optional)", "ادائیگی کے سابقہ مطالبات (اختیاری)") },
    ],
    clauses: [
      ...header("(RECOVERY OF MONEY)", "(وصولیٔ رقم)"),
      { key: "facts", kind: "clause", body: { en: "That {{basis}}", ur: "یہ کہ {{basis}}" } },
      { key: "owed", kind: "clause", body: {
        en: `That a sum of ${rs("amount_due").en} is due and payable by you, which you have failed to pay despite it being lawfully due.`,
        ur: `یہ کہ ${rs("amount_due").ur} کی رقم آپ کے ذمے واجب الادا ہے، جو قانوناً واجب ہونے کے باوجود آپ ادا کرنے میں ناکام رہے ہیں۔` } },
      { key: "prior", kind: "clause", includeWhen: { field: "previous_demands", op: "truthy" }, body: {
        en: "That repeated requests were made to you for payment, namely: {{previous_demands}}, but to no avail.", ur: "یہ کہ آپ سے ادائیگی کے لیے بارہا مطالبہ کیا گیا، یعنی: {{previous_demands}}، لیکن بے سود۔" } },
      { key: "demand", kind: "clause", body: {
        en: "You are therefore called upon to pay the said amount within {{days_to_comply}} days of receipt of this notice.",
        ur: "لہٰذا آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر مذکورہ رقم ادا کریں۔" } },
      ...footer({ en: "pay the said amount", ur: "مذکورہ رقم ادا نہ کریں" }),
    ],
  } } as LibraryTemplate;
})();

/* ---------------- Cheque dishonour ---------------- */
const cheque = (() => {
  const c = common("notice-cheque-dishonour", { en: "Legal Notice for Cheque Dishonour", ur: "چیک باؤنس کا قانونی نوٹس" },
    ["Demand payment after a cheque given to you has bounced.", "آپ کو دیا گیا چیک باؤنس ہونے کے بعد ادائیگی کا مطالبہ کریں۔"]);
  return { docSlug: c.docSlug, variantSlug: c.variantSlug, def: { ...c.base,
    sections: sections(bi("The cheque", "چیک")),
    fields: [
      ...partyFields,
      { key: "cheque_no", section: "details", type: "text", required: true, label: bi("Cheque number", "چیک نمبر") },
      { key: "cheque_date", section: "details", type: "date", required: true, label: bi("Date on the cheque", "چیک کی تاریخ") },
      amount("cheque_amount", "details", bi("Cheque amount (PKR)", "چیک کی رقم (روپے)")),
      { key: "drawn_on", section: "details", type: "text", required: true, label: bi("Bank and branch it is drawn on", "جس بینک و برانچ کا چیک ہے") },
      { key: "presented_date", section: "details", type: "date", required: true, validation: { notFuture: true }, label: bi("Date presented to the bank", "بینک میں پیش کرنے کی تاریخ") },
      { key: "dishonour_reason", section: "details", type: "text", required: true, label: bi("Reason given by the bank", "بینک کی بیان کردہ وجہ"), placeholder: "e.g. insufficient funds" },
      { key: "consideration", section: "details", type: "textarea", required: true, label: bi("What the cheque was given for", "چیک کس عوض دیا گیا"), placeholder: "e.g. repayment of a loan / payment for goods supplied" },
    ],
    clauses: [
      ...header("(DISHONOUR OF CHEQUE)", "(چیک کی عدم ادائیگی)"),
      { key: "issued", kind: "clause", body: {
        en: `That you issued cheque No. {{cheque_no}} dated {{cheque_date|date}} for ${rs("cheque_amount").en}, drawn on {{drawn_on}}, in favour of {{sender_name}} towards {{consideration}}.`,
        ur: `یہ کہ آپ نے {{sender_name}} کے حق میں {{consideration}} کے عوض چیک نمبر {{cheque_no}} مورخہ {{cheque_date|date}} مالیتی ${rs("cheque_amount").ur}، {{drawn_on}} پر جاری کیا۔` } },
      { key: "dishonoured", kind: "clause", body: {
        en: "That the said cheque was presented for payment on {{presented_date|date}} and was dishonoured by the bank with the remark \"{{dishonour_reason}}\".",
        ur: "یہ کہ مذکورہ چیک {{presented_date|date}} کو ادائیگی کے لیے پیش کیا گیا جو بینک نے \"{{dishonour_reason}}\" کے ریمارکس کے ساتھ واپس کر دیا۔" } },
      { key: "liability", kind: "clause", body: {
        en: "That dishonestly issuing a cheque which is dishonoured is an offence under section 489-F of the Pakistan Penal Code, 1860, and the amount is also recoverable through civil proceedings, including a summary suit under Order XXXVII of the Code of Civil Procedure, 1908.",
        ur: "یہ کہ بددیانتی سے ایسا چیک جاری کرنا جو باؤنس ہو جائے مجموعہ تعزیراتِ پاکستان 1860 کی دفعہ \u202A489-F\u202C کے تحت جرم ہے، اور یہ رقم دیوانی کارروائی بشمول ضابطہ دیوانی 1908 کے آرڈر \u202AXXXVII\u202C کے تحت سمری دعویٰ کے ذریعے بھی قابلِ وصول ہے۔" } },
      { key: "demand", kind: "clause", body: {
        en: "You are therefore called upon to pay the cheque amount within {{days_to_comply}} days of receipt of this notice.",
        ur: "لہٰذا آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر چیک کی رقم ادا کریں۔" } },
      ...footer({ en: "pay the cheque amount", ur: "چیک کی رقم ادا نہ کریں" }),
    ],
  } } as LibraryTemplate;
})();

/* ---------------- Non-payment of rent ---------------- */
const rent = (() => {
  const c = common("notice-non-payment-of-rent", { en: "Legal Notice for Non-Payment of Rent", ur: "عدم ادائیگیٔ کرایہ کا قانونی نوٹس" },
    ["Demand unpaid rent from a tenant, warning of eviction proceedings.", "کرایہ دار سے بقایا کرایہ کا مطالبہ اور بے دخلی کی کارروائی کی تنبیہ۔"]);
  return { docSlug: c.docSlug, variantSlug: c.variantSlug, def: { ...c.base,
    sections: sections(bi("The tenancy and arrears", "کرایہ داری اور بقایا جات")),
    fields: [
      ...partyFields,
      { key: "premises_address", section: "details", type: "textarea", required: true, label: bi("Rented premises", "کرایہ کی جگہ") },
      amount("monthly_rent", "details", bi("Monthly rent (PKR)", "ماہانہ کرایہ (روپے)")),
      { key: "months_unpaid", section: "details", type: "text", required: true, label: bi("Months unpaid", "کن مہینوں کا کرایہ ادا نہیں ہوا"), placeholder: "e.g. August to October 2026" },
      amount("arrears", "details", bi("Total arrears (PKR)", "کل بقایا جات (روپے)")),
      { key: "demand_vacate", section: "details", type: "checkbox", label: bi("Also demand that the tenant vacate", "کرایہ دار سے جگہ خالی کرنے کا مطالبہ بھی کریں") },
    ],
    clauses: [
      ...header("(NON-PAYMENT OF RENT)", "(عدم ادائیگیٔ کرایہ)"),
      { key: "tenant", kind: "clause", body: {
        en: `That you are a tenant of {{premises_address}} at a monthly rent of ${rs("monthly_rent").en}.`,
        ur: `یہ کہ آپ {{premises_address}} میں ${rs("monthly_rent").ur} ماہانہ کرایہ پر کرایہ دار ہیں۔` } },
      { key: "default", kind: "clause", body: {
        en: `That you have failed to pay the rent for {{months_unpaid}}, and arrears of ${rs("arrears").en} are outstanding.`,
        ur: `یہ کہ آپ {{months_unpaid}} کا کرایہ ادا کرنے میں ناکام رہے ہیں، اور ${rs("arrears").ur} کے بقایا جات واجب الادا ہیں۔` } },
      { key: "demand", kind: "clause", body: {
        en: "You are therefore called upon to pay the arrears within {{days_to_comply}} days of receipt of this notice.",
        ur: "لہٰذا آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر بقایا جات ادا کریں۔" } },
      { key: "vacate", kind: "clause", includeWhen: { field: "demand_vacate", op: "truthy" }, body: {
        en: "Owing to your default, you are further called upon to vacate the premises and hand over vacant possession within the same period.",
        ur: "آپ کی نادہندگی کے باعث آپ سے مزید مطالبہ کیا جاتا ہے کہ اسی مدت میں جگہ خالی کر کے اس کا خالی قبضہ حوالے کریں۔" } },
      ...footer({ en: "comply with this notice", ur: "اس نوٹس کی تعمیل نہ کریں" }),
    ],
  } } as LibraryTemplate;
})();

export const NOTICES: LibraryTemplate[] = [recovery, cheque, rent];
