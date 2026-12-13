import type { FieldDef } from "@/lib/engine";
import {
  amount, bi, describe, executionFields, executionSection, person, rs, SEED_TAG, witnessClause, witnessFields, witnessSection,
  type LibraryTemplate,
} from "./common";

export const CONTRACT_BASIS =
  "Contract Act, 1872 (formation, consideration, breach and compensation ss. 73–74); Specific Relief Act, 1877 (injunctions); Stamp Act, 1899 as amended provincially — confirm duty for agreements/bonds; Qanun-e-Shahadat Order, 1984, Art. 17 (financial or future obligations reduced to writing to be attested by two adult witnesses). Reviewing lawyer: confirm suitability, especially for parties that are companies or firms (authority to sign).";

/* ---------------- Party block that works for individuals or organisations ---------------- */
export const party = (p: string, section: string): FieldDef[] => [
  { key: `${p}_name`, section, type: "text", required: true, label: bi("Name (person or organisation)", "نام (شخص یا ادارہ)") },
  { key: `${p}_description`, section, type: "text", required: true, label: bi("Description", "تعارف"),
    placeholder: "e.g. son of Muhammad Raza, CNIC 35202-1234567-1 / a company incorporated in Pakistan" },
  { key: `${p}_address`, section, type: "textarea", required: true, label: bi("Address / registered office", "پتہ / رجسٹرڈ دفتر") },
  { key: `${p}_signatory`, section, type: "text", label: bi("Signing on its behalf (if an organisation)", "ادارے کی جانب سے دستخط کنندہ (اگر ادارہ ہو)"), placeholder: "e.g. Ali Khan, Director" },
];
export const partyText = (p: string) => ({ en: `{{${p}_name}}, {{${p}_description}}, of {{${p}_address}}`, ur: `{{${p}_name}}، {{${p}_description}}، بمقام {{${p}_address}}` });

/* ---------------- Non-Disclosure Agreement ---------------- */
const nda: LibraryTemplate = {
  docSlug: "non-disclosure-agreement", variantSlug: "standard",
  def: {
    documentName: bi("Non-Disclosure Agreement", "رازداری کا معاہدہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Protect confidential information you share with a business partner, supplier, employee or investor.",
    documentDescriptionUr: "کاروباری شراکت دار، سپلائر، ملازم یا سرمایہ کار کے ساتھ شیئر کی گئی خفیہ معلومات کا تحفظ کریں۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: CONTRACT_BASIS,
    formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "first", title: bi("First party", "فریقِ اول") }, { key: "second", title: bi("Second party", "فریقِ دوم") },
      { key: "terms", title: bi("Terms", "شرائط") }, witnessSection(), executionSection],
    fields: [
      ...party("first", "first"), ...party("second", "second"),
      { key: "nda_type", section: "terms", type: "radio", required: true, label: bi("Who is sharing information?", "معلومات کون شیئر کر رہا ہے؟"), options: [
        { value: "mutual", label: bi("Both parties (mutual)", "دونوں فریق (باہمی)") },
        { value: "one_way", label: bi("Only the first party", "صرف فریقِ اول") },
      ] },
      { key: "purpose", section: "terms", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Purpose of sharing", "شیئر کرنے کا مقصد"), placeholder: "e.g. evaluating a possible distribution partnership" },
      { key: "term_years", section: "terms", type: "number", required: true, validation: { min: 1, max: 10 }, label: bi("Confidentiality lasts (years)", "رازداری کی مدت (سال)"), placeholder: "3" },
      { key: "court_city", section: "terms", type: "text", required: true, label: bi("Courts of which city have jurisdiction", "کس شہر کی عدالتوں کو دائرہ اختیار ہوگا") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "NON-DISCLOSURE AGREEMENT", ur: "رازداری کا معاہدہ" } },
      { key: "parties", kind: "preamble", numbered: false, body: {
        en: `This Agreement is made at {{city}} on {{execution_date|date}} BETWEEN ${partyText("first").en} (the "First Party") AND ${partyText("second").en} (the "Second Party").`,
        ur: `یہ معاہدہ بمقام {{city}} بتاریخ {{execution_date|date}} ${partyText("first").ur} ("فریقِ اول") اور ${partyText("second").ur} ("فریقِ دوم") کے درمیان طے پایا۔` } },
      { key: "purpose", kind: "clause", body: {
        en: "Purpose. The parties wish to exchange information for the following purpose: {{purpose}} (the \"Purpose\").",
        ur: "مقصد۔ فریقین درج ذیل مقصد کے لیے معلومات کا تبادلہ کرنا چاہتے ہیں: {{purpose}} (\"مقصد\")۔" } },
      { key: "mutual", kind: "clause", includeWhen: { field: "nda_type", op: "eq", value: "mutual" }, body: {
        en: "Confidential Information. \"Confidential Information\" means all non-public business, technical, financial and personal information disclosed by either party (the \"Discloser\") to the other (the \"Recipient\") in connection with the Purpose, in any form.",
        ur: "خفیہ معلومات۔ \"خفیہ معلومات\" سے مراد وہ تمام غیر عوامی کاروباری، تکنیکی، مالی اور ذاتی معلومات ہیں جو کسی بھی فریق (\"افشا کنندہ\") نے مقصد کے سلسلے میں دوسرے فریق (\"وصول کنندہ\") کو کسی بھی شکل میں فراہم کیں۔" } },
      { key: "oneway", kind: "clause", includeWhen: { field: "nda_type", op: "eq", value: "one_way" }, body: {
        en: "Confidential Information. \"Confidential Information\" means all non-public business, technical, financial and personal information disclosed by the First Party (the \"Discloser\") to the Second Party (the \"Recipient\") in connection with the Purpose, in any form.",
        ur: "خفیہ معلومات۔ \"خفیہ معلومات\" سے مراد وہ تمام غیر عوامی کاروباری، تکنیکی، مالی اور ذاتی معلومات ہیں جو فریقِ اول (\"افشا کنندہ\") نے مقصد کے سلسلے میں فریقِ دوم (\"وصول کنندہ\") کو کسی بھی شکل میں فراہم کیں۔" } },
      { key: "obligations", kind: "clause", body: {
        en: "Obligations. The Recipient shall (a) use the Confidential Information only for the Purpose; (b) not disclose it to anyone except its employees and advisers who need to know it for the Purpose and are bound by confidentiality obligations no less strict than these; and (c) protect it with at least reasonable care.",
        ur: "ذمہ داریاں۔ وصول کنندہ (الف) خفیہ معلومات صرف مقصد کے لیے استعمال کرے گا؛ (ب) انہیں اپنے ان ملازمین و مشیروں کے سوا کسی پر ظاہر نہیں کرے گا جنہیں مقصد کے لیے ان کا علم ضروری ہو اور جو کم از کم اتنی ہی سخت رازداری کے پابند ہوں؛ اور (ج) کم از کم معقول احتیاط سے ان کی حفاظت کرے گا۔" } },
      { key: "exceptions", kind: "clause", body: {
        en: "Exceptions. These obligations do not apply to information that is or becomes public through no fault of the Recipient, was lawfully known to the Recipient before disclosure, is lawfully received from a third party without restriction, or must be disclosed by law or order of a court or authority (in which case the Recipient shall, where lawful, give the Discloser prompt notice).",
        ur: "استثنیٰ۔ یہ ذمہ داریاں ان معلومات پر لاگو نہیں ہوں گی جو وصول کنندہ کی غلطی کے بغیر عوامی ہوں یا ہو جائیں، افشا سے پہلے وصول کنندہ کو جائز طور پر معلوم تھیں، کسی تیسرے فریق سے بلا پابندی جائز طور پر حاصل ہوں، یا قانون یا عدالت/اتھارٹی کے حکم پر ظاہر کرنا لازم ہو (اس صورت میں جہاں جائز ہو وصول کنندہ افشا کنندہ کو فوری اطلاع دے گا)۔" } },
      { key: "return", kind: "clause", body: {
        en: "Return. On request, the Recipient shall promptly return or destroy the Confidential Information and confirm this in writing.",
        ur: "واپسی۔ مطالبے پر وصول کنندہ خفیہ معلومات فوری واپس یا تلف کرے گا اور اس کی تحریری تصدیق کرے گا۔" } },
      { key: "term", kind: "clause", body: {
        en: "Term. The obligations in this Agreement continue for {{term_years}} year(s) from the date of this Agreement.",
        ur: "مدت۔ اس معاہدے کی ذمہ داریاں اس معاہدے کی تاریخ سے {{term_years}} سال تک جاری رہیں گی۔" } },
      { key: "no_rights", kind: "clause", body: {
        en: "No other rights. No licence or ownership of any Confidential Information is granted, and neither party is obliged to enter into any further transaction.",
        ur: "دیگر حقوق نہیں۔ کسی خفیہ معلومات کا کوئی لائسنس یا ملکیت نہیں دی جا رہی، اور کوئی فریق کسی مزید لین دین کا پابند نہیں۔" } },
      { key: "remedies", kind: "clause", body: {
        en: "Remedies and law. A breach may cause irreparable harm, and the Discloser may seek an injunction in addition to damages. This Agreement is governed by the laws of Pakistan, and the courts at {{court_city}} shall have jurisdiction.",
        ur: "دادرسی اور قانون۔ خلاف ورزی ناقابلِ تلافی نقصان کا باعث بن سکتی ہے، اور افشا کنندہ ہرجانے کے علاوہ حکمِ امتناعی بھی طلب کر سکتا ہے۔ یہ معاہدہ پاکستان کے قوانین کے تابع ہے اور {{court_city}} کی عدالتوں کو دائرہ اختیار حاصل ہوگا۔" } },
      { key: "signatures", kind: "signature_block", body: {
        en: "______________________\nFIRST PARTY: {{first_name}}\n{{first_signatory?}}\n\n______________________\nSECOND PARTY: {{second_name}}\n{{second_signatory?}}",
        ur: "______________________\nفریقِ اول: {{first_name}}\n{{first_signatory?}}\n\n______________________\nفریقِ دوم: {{second_name}}\n{{second_signatory?}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- Loan Agreement (interest-free) ---------------- */
const loan: LibraryTemplate = {
  docSlug: "loan-agreement", variantSlug: "standard",
  def: {
    documentName: bi("Loan Agreement", "قرض کا معاہدہ"), variantName: bi("Interest-free (qarz-e-hasana)", "بلا سود (قرضِ حسنہ)"),
    variantDescriptionEn: "A personal loan between individuals with no interest.", variantDescriptionUr: "افراد کے درمیان بلا سود ذاتی قرض۔",
    documentDescriptionEn: "Record a personal loan: amount, how and when it will be repaid, and what happens on default.",
    documentDescriptionUr: "ذاتی قرض کا اندراج: رقم، واپسی کا طریقہ و وقت، اور نادہندگی کی صورت۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: CONTRACT_BASIS + " Interest-free by design; charging interest raises regulatory and Shariah questions the reviewing lawyer should consider.",
    formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "lender", title: bi("Lender", "قرض دہندہ") }, { key: "borrower", title: bi("Borrower", "قرض دار") },
      { key: "loan", title: bi("The loan", "قرض") }, witnessSection(), executionSection],
    fields: [
      ...person("lender", "lender", { phone: "optional" }), ...person("borrower", "borrower", { phone: "optional" }),
      amount("loan_amount", "loan", bi("Loan amount (PKR)", "قرض کی رقم (روپے)")),
      { key: "paid_by", section: "loan", type: "text", required: true, label: bi("How the loan was handed over", "قرض کیسے دیا گیا"), placeholder: "e.g. bank transfer to account no. … on 1 Nov 2026" },
      { key: "purpose", section: "loan", type: "text", label: bi("Purpose (optional)", "مقصد (اختیاری)") },
      { key: "repayment", section: "loan", type: "radio", required: true, label: bi("Repayment", "واپسی"), options: [
        { value: "lump", label: bi("In one payment", "یکمشت") }, { value: "installments", label: bi("In monthly instalments", "ماہانہ اقساط میں") },
      ] },
      { key: "repay_date", section: "loan", type: "date", label: bi("Repay by", "واپسی کی تاریخ"), validation: { notPast: true },
        showWhen: { field: "repayment", op: "eq", value: "lump" }, requiredWhen: { field: "repayment", op: "eq", value: "lump" } },
      { key: "installment_count", section: "loan", type: "number", label: bi("Number of instalments", "اقساط کی تعداد"), validation: { min: 2, max: 120 },
        showWhen: { field: "repayment", op: "eq", value: "installments" }, requiredWhen: { field: "repayment", op: "eq", value: "installments" } },
      { key: "installment_amount", section: "loan", type: "currency", label: bi("Amount of each instalment (PKR)", "ہر قسط کی رقم (روپے)"), validation: { min: 1 },
        showWhen: { field: "repayment", op: "eq", value: "installments" }, requiredWhen: { field: "repayment", op: "eq", value: "installments" } },
      { key: "first_installment", section: "loan", type: "date", label: bi("First instalment due on", "پہلی قسط کی تاریخ"),
        showWhen: { field: "repayment", op: "eq", value: "installments" }, requiredWhen: { field: "repayment", op: "eq", value: "installments" } },
      { key: "security_cheque", section: "loan", type: "text", label: bi("Security cheque given (optional — cheque no. and bank)", "ضمانتی چیک (اختیاری — نمبر اور بینک)") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "LOAN AGREEMENT", ur: "قرض کا معاہدہ" } },
      { key: "parties", kind: "preamble", numbered: false, body: {
        en: `This Loan Agreement is made at {{city}} on {{execution_date|date}} BETWEEN ${describe("lender").en} (the "Lender") AND ${describe("borrower").en} (the "Borrower").`,
        ur: `یہ قرض کا معاہدہ بمقام {{city}} بتاریخ {{execution_date|date}} ${describe("lender").ur} ("قرض دہندہ") اور ${describe("borrower").ur} ("قرض دار") کے درمیان طے پایا۔` } },
      { key: "loan", kind: "clause", body: {
        en: `The Lender has lent, and the Borrower acknowledges having received, ${rs("loan_amount").en} by {{paid_by}}.`,
        ur: `قرض دہندہ نے ${rs("loan_amount").ur} بذریعہ {{paid_by}} بطور قرض دیے ہیں، اور قرض دار ان کی وصولی کا اقرار کرتا ہے۔` } },
      { key: "purpose", kind: "clause", includeWhen: { field: "purpose", op: "truthy" }, body: { en: "The loan is for: {{purpose}}.", ur: "قرض کا مقصد: {{purpose}}۔" } },
      { key: "no_interest", kind: "clause", body: {
        en: "The loan is interest-free (qarz-e-hasana). The Borrower shall repay only the principal amount.",
        ur: "یہ قرض بلا سود (قرضِ حسنہ) ہے۔ قرض دار صرف اصل رقم واپس کرے گا۔" } },
      { key: "lump", kind: "clause", includeWhen: { field: "repayment", op: "eq", value: "lump" }, body: {
        en: "The Borrower shall repay the full amount in one payment on or before {{repay_date|date}}.",
        ur: "قرض دار پوری رقم یکمشت {{repay_date|date}} یا اس سے پہلے واپس کرے گا۔" } },
      { key: "inst", kind: "clause", includeWhen: { field: "repayment", op: "eq", value: "installments" }, body: {
        en: `The Borrower shall repay the loan in {{installment_count}} monthly instalments of ${rs("installment_amount").en} each, the first falling due on {{first_installment|date}} and each subsequent instalment on the same day of each following month.`,
        ur: `قرض دار قرض {{installment_count}} ماہانہ اقساط میں واپس کرے گا، ہر قسط ${rs("installment_amount").ur} کی ہوگی، پہلی قسط {{first_installment|date}} کو واجب الادا ہوگی اور ہر اگلی قسط اس کے بعد ہر مہینے کی اسی تاریخ کو۔` } },
      { key: "prepay", kind: "clause", body: {
        en: "The Borrower may repay all or part of the loan early without any charge. Every repayment shall be made by bank transfer or against a written receipt.",
        ur: "قرض دار بغیر کسی اضافی رقم کے قرض کا کل یا جزوی حصہ قبل از وقت واپس کر سکتا ہے۔ ہر ادائیگی بینک منتقلی یا تحریری رسید کے عوض ہوگی۔" } },
      { key: "default", kind: "clause", includeWhen: { field: "repayment", op: "eq", value: "installments" }, body: {
        en: "If any two instalments remain unpaid for thirty days after falling due, the whole outstanding balance shall become immediately payable.",
        ur: "اگر کوئی دو اقساط واجب الادا ہونے کے تیس دن بعد تک ادا نہ ہوں تو پوری بقایا رقم فوری طور پر واجب الادا ہو جائے گی۔" } },
      { key: "cheque", kind: "clause", includeWhen: { field: "security_cheque", op: "truthy" }, body: {
        en: "As security, the Borrower has handed over cheque {{security_cheque}}, which the Lender may present only if the Borrower defaults, and shall return on full repayment.",
        ur: "بطور ضمانت قرض دار نے چیک {{security_cheque}} حوالے کیا ہے، جسے قرض دہندہ صرف نادہندگی کی صورت میں پیش کر سکے گا، اور مکمل ادائیگی پر واپس کر دے گا۔" } },
      { key: "recovery", kind: "clause", body: {
        en: "If the Borrower fails to repay as agreed, the Lender may recover the outstanding amount together with costs through proceedings in accordance with law.",
        ur: "اگر قرض دار طے شدہ طریقے سے ادائیگی نہ کرے تو قرض دہندہ قانون کے مطابق کارروائی کے ذریعے بقایا رقم مع اخراجات وصول کر سکے گا۔" } },
      { key: "signatures", kind: "signature_block", body: {
        en: "______________________\nLENDER\n{{lender_name}}\nCNIC: {{lender_cnic}}\n\n______________________\nBORROWER\n{{borrower_name}}\nCNIC: {{borrower_cnic}}",
        ur: "______________________\nقرض دہندہ\n{{lender_name}}\nشناختی کارڈ: {{lender_cnic}}\n\n______________________\nقرض دار\n{{borrower_name}}\nشناختی کارڈ: {{borrower_cnic}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- Debt Acknowledgment ---------------- */
const debt: LibraryTemplate = {
  docSlug: "debt-acknowledgment", variantSlug: "standard",
  def: {
    documentName: bi("Debt Acknowledgment Agreement", "اقرارِ قرض نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "The debtor confirms in writing how much they owe and when they will pay.",
    documentDescriptionUr: "مقروض تحریری طور پر تسلیم کرتا ہے کہ اس کے ذمے کتنی رقم ہے اور وہ کب ادا کرے گا۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG,
    legalBasis: CONTRACT_BASIS + " Limitation Act, 1908, s. 19 — a written, signed acknowledgment of liability before limitation expires starts a fresh period.",
    formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "debtor", title: bi("Debtor (who owes)", "مقروض") }, { key: "creditor", title: bi("Creditor (who is owed)", "قرض خواہ") },
      { key: "debt", title: bi("The debt", "قرض") }, witnessSection(), executionSection],
    fields: [
      ...person("debtor", "debtor", { phone: "optional" }), ...person("creditor", "creditor"),
      amount("debt_amount", "debt", bi("Amount owed (PKR)", "واجب الادا رقم (روپے)")),
      { key: "debt_reason", section: "debt", type: "textarea", required: true, label: bi("What the debt is for", "قرض کس بابت ہے"), placeholder: "e.g. loan received in cash on 5 May 2026" },
      { key: "pay_by", section: "debt", type: "date", required: true, label: bi("Will be paid by", "ادائیگی کی آخری تاریخ") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "ACKNOWLEDGMENT OF DEBT", ur: "اقرار نامہ قرض" } },
      { key: "preamble", kind: "preamble", numbered: false, body: {
        en: `I, ${describe("debtor").en} (the "Debtor"), hereby acknowledge and declare as follows in favour of ${describe("creditor").en} (the "Creditor"):`,
        ur: `میں، ${describe("debtor").ur} ("مقروض")، بذریعہ ہذا ${describe("creditor").ur} ("قرض خواہ") کے حق میں درج ذیل اقرار کرتا/کرتی ہوں:` } },
      { key: "owe", kind: "clause", body: {
        en: `That I owe the Creditor ${rs("debt_amount").en} on account of {{debt_reason}}, and this amount is lawfully due from me.`,
        ur: `یہ کہ میرے ذمے قرض خواہ کے ${rs("debt_amount").ur} بابت {{debt_reason}} واجب الادا ہیں، اور یہ رقم مجھ پر قانوناً واجب ہے۔` } },
      { key: "pay", kind: "clause", body: {
        en: "That I undertake to pay the said amount to the Creditor on or before {{pay_by|date}}.",
        ur: "یہ کہ میں مذکورہ رقم {{pay_by|date}} یا اس سے پہلے قرض خواہ کو ادا کرنے کا عہد کرتا/کرتی ہوں۔" } },
      { key: "recover", kind: "clause", body: {
        en: "That if I fail to pay, the Creditor shall be entitled to recover the amount together with costs through legal proceedings, and this acknowledgment may be used as evidence against me.",
        ur: "یہ کہ اگر میں ادائیگی نہ کروں تو قرض خواہ قانونی کارروائی کے ذریعے رقم مع اخراجات وصول کرنے کا حقدار ہوگا، اور یہ اقرار نامہ میرے خلاف بطور ثبوت استعمال ہو سکے گا۔" } },
      { key: "free", kind: "clause", body: {
        en: "That I have signed this acknowledgment of my own free will, in sound mind, without any pressure.",
        ur: "یہ کہ میں نے یہ اقرار نامہ اپنی آزاد مرضی سے، ہوش و حواس میں، بغیر کسی دباؤ کے دستخط کیا ہے۔" } },
      { key: "signatures", kind: "signature_block", body: {
        en: "Signed at {{city}}, {{province}} on {{execution_date|date}}.\n\n______________________\nDEBTOR\n{{debtor_name}}\nCNIC: {{debtor_cnic}}",
        ur: "مقام {{city}}، {{province}}، بتاریخ {{execution_date|date}} دستخط کیے گئے۔\n\n______________________\nمقروض\n{{debtor_name}}\nشناختی کارڈ: {{debtor_cnic}}" } },
      witnessClause,
    ],
  },
};

export const BUSINESS: LibraryTemplate[] = [nda, loan, debt];
