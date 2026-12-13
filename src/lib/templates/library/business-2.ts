import type { ClauseDef, FieldDef, SectionDef } from "@/lib/engine";
import {
  amount, bi, cl, executionFields, executionSection, rs, SEED_TAG, witnessClause, witnessFields, witnessSection, type LibraryTemplate,
} from "./common";
import { CONTRACT_BASIS, party, partyText } from "./business";

/** Two parties that may be individuals or organisations. */
function bizDeed(o: {
  docSlug: string; name: { en: string; ur: string }; desc: [string, string]; basis: string;
  a: [string, string]; b: [string, string]; middle: SectionDef[]; fields: FieldDef[]; clauses: ClauseDef[]; courtCity?: boolean;
}): LibraryTemplate {
  return { docSlug: o.docSlug, variantSlug: "standard", def: {
    documentName: bi(o.name.en, o.name.ur), variantName: bi("Standard", "معیاری"), documentDescriptionEn: o.desc[0], documentDescriptionUr: o.desc[1],
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: o.basis, formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "a", title: bi(o.a[0], o.a[1]) }, { key: "b", title: bi(o.b[0], o.b[1]) }, ...o.middle, witnessSection(), executionSection],
    fields: [...party("a", "a"), ...party("b", "b"), ...o.fields,
      ...(o.courtCity !== false ? [{ key: "court_city", section: o.middle[o.middle.length - 1].key, type: "text" as const, required: true, label: bi("Courts of which city have jurisdiction", "کس شہر کی عدالتوں کو دائرہ اختیار ہوگا") }] : []),
      ...witnessFields, ...executionFields()],
    clauses: [
      { key: "title", kind: "title", body: { en: o.name.en.toUpperCase(), ur: o.name.ur } },
      { key: "parties", kind: "preamble", numbered: false, body: {
        en: `This ${o.name.en} is made at {{city}} on {{execution_date|date}} BETWEEN ${partyText("a").en} (the "${o.a[0]}") AND ${partyText("b").en} (the "${o.b[0]}").`,
        ur: `یہ ${o.name.ur} بمقام {{city}} بتاریخ {{execution_date|date}} ${partyText("a").ur} ("${o.a[1]}") اور ${partyText("b").ur} ("${o.b[1]}") کے درمیان طے پایا۔` } },
      ...o.clauses,
      ...(o.courtCity !== false ? [cl("law", "This agreement is governed by the laws of Pakistan. Disputes shall first be attempted to be resolved amicably, failing which the courts at {{court_city}} shall have jurisdiction.", "یہ معاہدہ پاکستان کے قوانین کے تابع ہے۔ تنازعات کو پہلے باہمی طور پر حل کرنے کی کوشش کی جائے گی، بصورتِ دیگر {{court_city}} کی عدالتوں کو دائرہ اختیار حاصل ہوگا۔")] : []),
      cl("entire", "This document contains the whole agreement between the parties on its subject and may be changed only in writing signed by both parties.", "یہ دستاویز اس موضوع پر فریقین کے مکمل معاہدے پر مشتمل ہے اور اس میں تبدیلی صرف دونوں فریقین کی دستخط شدہ تحریر سے ہو سکتی ہے۔"),
      { key: "signatures", kind: "signature_block", body: {
        en: `______________________\n${o.a[0].toUpperCase()}: {{a_name}}\n{{a_signatory?}}\n\n______________________\n${o.b[0].toUpperCase()}: {{b_name}}\n{{b_signatory?}}`,
        ur: `______________________\n${o.a[1]}: {{a_name}}\n{{a_signatory?}}\n\n______________________\n${o.b[1]}: {{b_name}}\n{{b_signatory?}}` } },
      witnessClause,
    ],
  } };
}

/* ---------------- Partnership (multi-partner) ---------------- */
const PARTNERSHIP_BASIS = "Partnership Act, 1932 (s. 4 definition; ss. 11–17 partners' relations; s. 58 registration with the Registrar of Firms; s. 69 effect of non-registration on suits); Stamp Act, 1899 (partnership instrument). " + CONTRACT_BASIS;

const partnership: LibraryTemplate = {
  docSlug: "partnership-agreement", variantSlug: "standard",
  def: {
    documentName: bi("Partnership Agreement", "شراکت نامہ"), variantName: bi("Partnership at will", "مرضی کی شراکت"),
    documentDescriptionEn: "Set up a business partnership: partners, capital, profit shares, management, banking and exit. Register the firm with the Registrar of Firms.",
    documentDescriptionUr: "کاروباری شراکت قائم کریں: شراکت دار، سرمایہ، منافع کے حصے، انتظام، بینکاری اور علیحدگی۔ فرم کو رجسٹرار آف فرمز کے پاس رجسٹر کروائیں۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: PARTNERSHIP_BASIS, formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
    sections: [
      { key: "partners", title: bi("Partners", "شراکت دار"), repeat: { min: 2, max: 20, itemLabel: bi("Partner", "شراکت دار") } },
      { key: "firm", title: bi("The firm", "فرم") }, { key: "rules", title: bi("Management and banking", "انتظام اور بینکاری") }, witnessSection(), executionSection,
    ],
    fields: [
      { key: "pt_name", section: "partners", type: "text", required: true, label: bi("Name", "نام") },
      { key: "pt_parent", section: "partners", type: "text", required: true, label: bi("Father's / husband's name", "والد / شوہر کا نام") },
      { key: "pt_cnic", section: "partners", type: "cnic", required: true, sensitive: true, label: bi("CNIC", "شناختی کارڈ") },
      { key: "pt_address", section: "partners", type: "text", required: true, label: bi("Address", "پتہ") },
      { key: "pt_capital", section: "partners", type: "currency", required: true, validation: { min: 0 }, label: bi("Capital contributed (PKR)", "سرمایہ (روپے)") },
      { key: "pt_share", section: "partners", type: "number", required: true, validation: { min: 1, max: 100 }, label: bi("Profit / loss share (%)", "منافع / نقصان میں حصہ (%)") },
      { key: "firm_name", section: "firm", type: "text", required: true, label: bi("Firm name", "فرم کا نام") },
      { key: "business", section: "firm", type: "text", required: true, label: bi("Nature of business", "کاروبار کی نوعیت") },
      { key: "place", section: "firm", type: "textarea", required: true, label: bi("Principal place of business", "کاروبار کا مرکزی مقام") },
      { key: "start_date", section: "firm", type: "date", required: true, label: bi("Partnership starts on", "شراکت کا آغاز") },
      { key: "managing", section: "rules", type: "text", required: true, label: bi("Managing partner(s)", "منتظم شراکت دار"), placeholder: "e.g. all partners jointly / Ali Raza" },
      { key: "bank_signing", section: "rules", type: "radio", required: true, label: bi("Bank account operated by", "بینک اکاؤنٹ کون چلائے گا"), options: [
        { value: "any_two", label: bi("any two partners jointly", "کوئی دو شراکت دار مل کر") }, { value: "managing", label: bi("the managing partner(s)", "منتظم شراکت دار") },
        { value: "all", label: bi("all partners jointly", "تمام شراکت دار مل کر") } ] },
      { key: "drawings", section: "rules", type: "currency", validation: { min: 1 }, label: bi("Monthly drawings allowed per partner (PKR, optional)", "فی شراکت دار ماہانہ نکاسی کی اجازت (روپے، اختیاری)") },
      { key: "court_city", section: "rules", type: "text", required: true, label: bi("Arbitration / courts city", "ثالثی / عدالتوں کا شہر") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "PARTNERSHIP DEED", ur: "شراکت نامہ" } },
      { key: "intro", kind: "preamble", numbered: false, body: { en: "This Partnership Deed is made at {{city}} on {{execution_date|date}} between:", ur: "یہ شراکت نامہ بمقام {{city}} بتاریخ {{execution_date|date}} درج ذیل کے درمیان تحریر کیا گیا:" } },
      { key: "pt", kind: "note", repeatOver: "partners", body: { en: "    {{$index}}. {{pt_name}}, son/daughter/wife of {{pt_parent}}, CNIC {{pt_cnic}}, of {{pt_address}}", ur: "    {{$index}}۔ {{pt_name}} ولد/دختر/زوجہ {{pt_parent}}، شناختی کارڈ {{pt_cnic}}، ساکن {{pt_address}}" } },
      cl("name", "The partners shall carry on the business of {{business}} in partnership under the name \"{{firm_name}}\" (the \"Firm\") at {{place}}, from {{start_date|date}}.", "شراکت دار {{start_date|date}} سے بمقام {{place}} \"{{firm_name}}\" (\"فرم\") کے نام سے {{business}} کا کاروبار شراکت میں کریں گے۔"),
      cl("duration", "The partnership is at will and shall continue until dissolved in accordance with this deed or by law.", "یہ شراکت مرضی کی شراکت ہے اور اس شراکت نامے یا قانون کے مطابق تحلیل ہونے تک جاری رہے گی۔"),
      cl("capital_intro", "The partners have contributed capital, and shall share profits and bear losses, as follows:", "شراکت داروں نے سرمایہ فراہم کیا ہے، اور منافع و نقصان میں حصہ درج ذیل ہوگا:"),
      { key: "cap", kind: "note", repeatOver: "partners", body: { en: "    {{pt_name}}: capital Rs. {{pt_capital|amount}}/-; share {{pt_share}}%", ur: "    {{pt_name}}: سرمایہ {{pt_capital|amount}}/- روپے؛ حصہ {{pt_share}} فیصد" } },
      cl("manage", "The business shall be managed by {{managing}}. Decisions outside the ordinary course of business (borrowing, buying or selling assets, admitting partners) require the written consent of all partners.", "کاروبار کا انتظام {{managing}} کریں گے۔ معمول سے ہٹ کر فیصلوں (قرض لینا، اثاثوں کی خرید و فروخت، نئے شراکت دار شامل کرنا) کے لیے تمام شراکت داروں کی تحریری رضامندی ضروری ہوگی۔"),
      cl("bank", "The Firm's bank account(s) shall be operated by {{bank_signing}}.", "فرم کے بینک اکاؤنٹ {{bank_signing}} چلائیں گے۔"),
      cl("drawings", `Each partner may draw up to ${rs("drawings").en} per month, to be adjusted against that partner's share of profit.`, `ہر شراکت دار ماہانہ ${rs("drawings").ur} تک نکال سکتا ہے، جو اس کے منافع کے حصے میں منہا ہوگا۔`, { field: "drawings", op: "truthy" }),
      cl("accounts", "Proper books of account shall be kept at the place of business, open to every partner, and closed and settled each 30th June.", "کاروبار کے مقام پر باقاعدہ حسابات رکھے جائیں گے جو ہر شراکت دار کے معائنے کے لیے کھلے ہوں گے، اور ہر 30 جون کو بند اور طے کیے جائیں گے۔"),
      cl("duties", "Every partner shall work diligently for the Firm, shall not carry on a competing business, and shall not use Firm property or credit for personal purposes.", "ہر شراکت دار فرم کے لیے محنت سے کام کرے گا، کوئی مسابقتی کاروبار نہیں کرے گا، اور فرم کی جائیداد یا ساکھ ذاتی مقاصد کے لیے استعمال نہیں کرے گا۔"),
      cl("retire", "A partner may retire by giving three months' written notice. On retirement or death, the outgoing partner or their heirs shall be paid their capital and share of profits as shown in accounts settled on that date, and the remaining partners may continue the business.", "کوئی شراکت دار تین ماہ کا تحریری نوٹس دے کر علیحدہ ہو سکتا ہے۔ علیحدگی یا وفات پر سبکدوش شراکت دار یا اس کے ورثاء کو اس تاریخ کے طے شدہ حسابات کے مطابق سرمایہ اور منافع کا حصہ ادا کیا جائے گا، اور باقی شراکت دار کاروبار جاری رکھ سکیں گے۔"),
      cl("register", "The partners shall get the Firm registered with the Registrar of Firms.", "شراکت دار فرم کو رجسٹرار آف فرمز کے پاس رجسٹر کروائیں گے۔"),
      cl("disputes", "Any dispute between the partners shall be referred to arbitration at {{court_city}}, failing which the courts at {{court_city}} shall have jurisdiction.", "شراکت داروں کے درمیان کوئی بھی تنازعہ {{court_city}} میں ثالثی کے سپرد کیا جائے گا، بصورتِ دیگر {{court_city}} کی عدالتوں کو دائرہ اختیار حاصل ہوگا۔"),
      { key: "psign", kind: "signature_block", repeatOver: "partners", body: { en: "______________________\n{{pt_name}}\nPartner", ur: "______________________\n{{pt_name}}\nشراکت دار" } },
      witnessClause,
    ],
  },
};

const dissolution: LibraryTemplate = {
  docSlug: "partnership-dissolution", variantSlug: "standard",
  def: {
    documentName: bi("Business Partnership Dissolution Agreement", "تحلیلِ شراکت نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "End a partnership: the dissolution date, who takes the business or assets, how liabilities are paid, and mutual release.",
    documentDescriptionUr: "شراکت ختم کریں: تحلیل کی تاریخ، کاروبار یا اثاثے کون لے گا، واجبات کیسے ادا ہوں گے، اور باہمی بریت۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: PARTNERSHIP_BASIS + " Dissolution: ss. 39–55; s. 45 liability for acts after dissolution until public notice; s. 63 notice to the Registrar.",
    formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "partners", title: bi("Partners", "شراکت دار"), repeat: { min: 2, max: 20, itemLabel: bi("Partner", "شراکت دار") } },
      { key: "terms", title: bi("Dissolution terms", "تحلیل کی شرائط") }, witnessSection(), executionSection],
    fields: [
      { key: "pt_name", section: "partners", type: "text", required: true, label: bi("Name", "نام") },
      { key: "pt_cnic", section: "partners", type: "cnic", required: true, sensitive: true, label: bi("CNIC", "شناختی کارڈ") },
      { key: "firm_name", section: "terms", type: "text", required: true, label: bi("Firm name", "فرم کا نام") },
      { key: "deed_date", section: "terms", type: "date", label: bi("Date of the partnership deed (optional)", "شراکت نامے کی تاریخ (اختیاری)") },
      { key: "dissolution_date", section: "terms", type: "date", required: true, label: bi("Dissolved with effect from", "تحلیل کب سے مؤثر") },
      { key: "continuing", section: "terms", type: "text", label: bi("Partner taking over the business (optional)", "کاروبار سنبھالنے والا شراکت دار (اختیاری)") },
      { key: "settlement", section: "terms", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("How assets and capital are settled", "اثاثوں اور سرمائے کا تصفیہ کیسے ہوگا"), placeholder: "e.g. Ali pays Bilal Rs. 1,500,000 for his share by 31-12-2026; stock and goodwill remain with Ali" },
      { key: "liabilities", section: "terms", type: "textarea", required: true, label: bi("Who pays the firm's debts", "فرم کے قرضے کون ادا کرے گا") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "DEED OF DISSOLUTION OF PARTNERSHIP", ur: "تحلیلِ شراکت نامہ" } },
      { key: "intro", kind: "preamble", numbered: false, body: { en: "This Deed is made at {{city}} on {{execution_date|date}} between the following partners of \"{{firm_name}}\":", ur: "یہ دستاویز بمقام {{city}} بتاریخ {{execution_date|date}} \"{{firm_name}}\" کے درج ذیل شراکت داروں کے درمیان تحریر کی گئی:" } },
      { key: "pt", kind: "note", repeatOver: "partners", body: { en: "    {{$index}}. {{pt_name}}, CNIC {{pt_cnic}}", ur: "    {{$index}}۔ {{pt_name}}، شناختی کارڈ {{pt_cnic}}" } },
      cl("deed", "The partners carried on business under a partnership deed dated {{deed_date|date}}.", "شراکت دار شراکت نامہ مورخہ {{deed_date|date}} کے تحت کاروبار کر رہے تھے۔", { field: "deed_date", op: "truthy" }),
      cl("dissolve", "The partnership is dissolved by mutual consent with effect from {{dissolution_date|date}}.", "شراکت باہمی رضامندی سے {{dissolution_date|date}} سے تحلیل کی جاتی ہے۔"),
      cl("continue", "{{continuing}} shall take over and may continue the business, including its name, goodwill and remaining assets, on the terms below.", "{{continuing}} درج ذیل شرائط پر کاروبار بشمول نام، ساکھ اور باقی اثاثے سنبھالیں گے اور جاری رکھ سکیں گے۔", { field: "continuing", op: "truthy" }),
      cl("settle", "Settlement of accounts: {{settlement}}", "حسابات کا تصفیہ: {{settlement}}"),
      cl("liab", "Liabilities of the firm: {{liabilities}}", "فرم کے واجبات: {{liabilities}}"),
      cl("notice", "The partners shall give public notice of the dissolution and notify the Registrar of Firms and the firm's bank, and no partner shall incur any liability in the firm's name after the dissolution date.", "شراکت دار تحلیل کا عوامی نوٹس دیں گے اور رجسٹرار آف فرمز اور فرم کے بینک کو مطلع کریں گے، اور تحلیل کی تاریخ کے بعد کوئی شراکت دار فرم کے نام پر کوئی ذمہ داری نہیں لے گا۔"),
      cl("release", "Subject to the above, each partner releases the others from all claims relating to the partnership.", "مذکورہ بالا کے تابع، ہر شراکت دار دوسروں کو شراکت سے متعلق تمام دعووں سے بری الذمہ قرار دیتا ہے۔"),
      { key: "psign", kind: "signature_block", repeatOver: "partners", body: { en: "______________________\n{{pt_name}}", ur: "______________________\n{{pt_name}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- MOU ---------------- */
const mou = bizDeed({
  docSlug: "memorandum-of-understanding", name: { en: "Memorandum of Understanding", ur: "یادداشتِ مفاہمت" },
  desc: ["Record what two parties intend to do together before a formal contract — mostly non-binding, with binding confidentiality.", "باقاعدہ معاہدے سے پہلے دو فریقین کے مشترکہ ارادوں کا اندراج — زیادہ تر غیر لازم، رازداری لازم۔"],
  basis: CONTRACT_BASIS, a: ["First Party", "فریقِ اول"], b: ["Second Party", "فریقِ دوم"],
  middle: [{ key: "terms", title: bi("Purpose and roles", "مقصد اور کردار") }],
  fields: [
    { key: "purpose", section: "terms", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Purpose of the collaboration", "اشتراک کا مقصد") },
    { key: "a_role", section: "terms", type: "textarea", required: true, label: bi("First party will…", "فریقِ اول…") },
    { key: "b_role", section: "terms", type: "textarea", required: true, label: bi("Second party will…", "فریقِ دوم…") },
    { key: "valid_months", section: "terms", type: "number", required: true, validation: { min: 1, max: 60 }, label: bi("Valid for (months)", "مدت (مہینے)") },
  ],
  clauses: [
    cl("purpose", "Purpose. The parties wish to cooperate for the following purpose: {{purpose}}.", "مقصد۔ فریقین درج ذیل مقصد کے لیے تعاون کرنا چاہتے ہیں: {{purpose}}۔"),
    cl("a", "The First Party intends to: {{a_role}}", "فریقِ اول کا ارادہ ہے کہ: {{a_role}}"),
    cl("b", "The Second Party intends to: {{b_role}}", "فریقِ دوم کا ارادہ ہے کہ: {{b_role}}"),
    cl("nonbinding", "Nature. This MOU records the parties' present intentions. Except for the clauses on confidentiality, costs and governing law, it is not legally binding and does not oblige either party to enter into a definitive agreement.", "نوعیت۔ یہ یادداشت فریقین کے موجودہ ارادوں کا اندراج ہے۔ رازداری، اخراجات اور قابلِ اطلاق قانون کی شقوں کے سوا یہ قانوناً لازم نہیں اور کسی فریق کو حتمی معاہدہ کرنے کا پابند نہیں کرتی۔"),
    cl("conf", "Confidentiality (binding). Each party shall keep confidential the non-public information received from the other under this MOU.", "رازداری (لازم)۔ ہر فریق اس یادداشت کے تحت دوسرے سے حاصل شدہ غیر عوامی معلومات کو خفیہ رکھے گا۔"),
    cl("costs", "Costs (binding). Each party bears its own costs.", "اخراجات (لازم)۔ ہر فریق اپنے اخراجات خود برداشت کرے گا۔"),
    cl("term", "This MOU remains valid for {{valid_months}} months unless replaced by a definitive agreement or ended by either party by written notice.", "یہ یادداشت {{valid_months}} ماہ تک مؤثر رہے گی، الا یہ کہ حتمی معاہدہ اس کی جگہ لے یا کوئی فریق تحریری نوٹس سے اسے ختم کر دے۔"),
  ],
});

/* ---------------- Service agreement ---------------- */
const service = bizDeed({
  docSlug: "service-agreement", name: { en: "Service Agreement", ur: "خدمات کا معاہدہ" },
  desc: ["Agree the services a provider will deliver, fees, payment terms, timelines and termination.", "خدمات فراہم کنندہ کی خدمات، فیس، ادائیگی کی شرائط، اوقات اور اختتام طے کریں۔"],
  basis: CONTRACT_BASIS + " Withholding tax on services under the Income Tax Ordinance, 2001 and provincial sales tax on services may apply — confirm.",
  a: ["Client", "مؤکل"], b: ["Service Provider", "خدمات فراہم کنندہ"],
  middle: [{ key: "terms", title: bi("Services and fees", "خدمات اور فیس") }],
  fields: [
    { key: "services", section: "terms", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Services to be provided", "فراہم کی جانے والی خدمات") },
    { key: "start_date", section: "terms", type: "date", required: true, label: bi("Start date", "آغاز کی تاریخ") },
    { key: "end_date", section: "terms", type: "date", label: bi("End date (optional)", "اختتامی تاریخ (اختیاری)") },
    { key: "fee_basis", section: "terms", type: "radio", required: true, label: bi("Fee", "فیس"), options: [
      { value: "fixed", label: bi("Fixed fee for the work", "کام کی مقررہ فیس") }, { value: "monthly", label: bi("Monthly retainer", "ماہانہ فیس") } ] },
    amount("fee", "terms", bi("Fee amount (PKR)", "فیس کی رقم (روپے)")),
    { key: "payment_terms", section: "terms", type: "text", required: true, label: bi("Payment terms", "ادائیگی کی شرائط"), placeholder: "e.g. 50% advance, 50% on completion; invoices payable within 15 days" },
    { key: "notice_days", section: "terms", type: "number", required: true, validation: { min: 0, max: 180 }, label: bi("Termination notice (days)", "اختتامی نوٹس (دن)"), placeholder: "30" },
  ],
  clauses: [
    cl("services", "Services. The Service Provider shall provide the following services with reasonable skill and care: {{services}}", "خدمات۔ خدمات فراہم کنندہ معقول مہارت اور احتیاط کے ساتھ درج ذیل خدمات فراہم کرے گا: {{services}}"),
    cl("term", "Term. This agreement starts on {{start_date|date}} and continues until the services are completed or it is terminated.", "مدت۔ یہ معاہدہ {{start_date|date}} سے شروع ہوگا اور خدمات مکمل ہونے یا اختتام تک جاری رہے گا۔"),
    cl("end", "This agreement shall end on {{end_date|date}} unless extended in writing.", "یہ معاہدہ {{end_date|date}} کو ختم ہوگا، الا یہ کہ تحریری طور پر توسیع کی جائے۔", { field: "end_date", op: "truthy" }),
    cl("fee_fixed", `Fee. The Client shall pay a fixed fee of ${rs("fee").en} on the following terms: {{payment_terms}}.`, `فیس۔ مؤکل درج ذیل شرائط پر ${rs("fee").ur} مقررہ فیس ادا کرے گا: {{payment_terms}}۔`, { field: "fee_basis", op: "eq", value: "fixed" }),
    cl("fee_month", `Fee. The Client shall pay ${rs("fee").en} per month on the following terms: {{payment_terms}}.`, `فیس۔ مؤکل درج ذیل شرائط پر ${rs("fee").ur} ماہانہ ادا کرے گا: {{payment_terms}}۔`, { field: "fee_basis", op: "eq", value: "monthly" }),
    cl("taxes", "Taxes. Fees are subject to applicable taxes, which the Client may withhold as required by law against a tax certificate.", "ٹیکس۔ فیس قابلِ اطلاق ٹیکسوں کے تابع ہے، جو مؤکل قانون کے مطابق ٹیکس سرٹیفکیٹ کے عوض منہا کر سکتا ہے۔"),
    cl("conf", "Confidentiality. Each party shall keep the other's confidential information secret during and after this agreement.", "رازداری۔ ہر فریق اس معاہدے کے دوران اور بعد میں دوسرے کی خفیہ معلومات راز میں رکھے گا۔"),
    cl("ip", "Work product. On full payment, the deliverables created specifically for the Client belong to the Client, except the Service Provider's pre-existing materials and know-how.", "کام کا نتیجہ۔ مکمل ادائیگی پر مؤکل کے لیے خصوصی طور پر تیار کردہ چیزیں مؤکل کی ملکیت ہوں گی، سوائے خدمات فراہم کنندہ کے پہلے سے موجود مواد اور مہارت کے۔"),
    cl("terminate", "Termination. Either party may terminate this agreement by {{notice_days}} days' written notice, or immediately if the other commits a material breach not remedied within 15 days of notice. Fees for services performed up to termination remain payable.", "اختتام۔ کوئی بھی فریق {{notice_days}} دن کے تحریری نوٹس سے، یا دوسرے فریق کی بنیادی خلاف ورزی نوٹس کے 15 دن میں درست نہ ہونے پر فوری طور پر یہ معاہدہ ختم کر سکتا ہے۔ اختتام تک کی گئی خدمات کی فیس واجب الادا رہے گی۔"),
    cl("independent", "The Service Provider is an independent contractor and not an employee of the Client.", "خدمات فراہم کنندہ آزاد ٹھیکیدار ہے، مؤکل کا ملازم نہیں۔"),
  ],
});

/* ---------------- Independent contractor ---------------- */
const contractor = bizDeed({
  docSlug: "independent-contractor-agreement", name: { en: "Independent Contractor Agreement", ur: "آزاد ٹھیکیدار کا معاہدہ" },
  desc: ["Engage a freelancer or consultant for a project, making clear they are not an employee.", "کسی فری لانسر یا کنسلٹنٹ کو منصوبے کے لیے مقرر کریں، یہ واضح کرتے ہوئے کہ وہ ملازم نہیں۔"],
  basis: CONTRACT_BASIS + " Distinguish from employment under provincial labour laws (control, integration, exclusivity) — misclassification risk.",
  a: ["Company", "ادارہ"], b: ["Contractor", "ٹھیکیدار"],
  middle: [{ key: "terms", title: bi("Project and payment", "منصوبہ اور ادائیگی") }],
  fields: [
    { key: "project", section: "terms", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Project / deliverables", "منصوبہ / مطلوبہ کام") },
    { key: "deadline", section: "terms", type: "date", required: true, label: bi("Delivery deadline", "حوالگی کی آخری تاریخ") },
    amount("fee", "terms", bi("Total fee (PKR)", "کل فیس (روپے)")),
    { key: "milestones", section: "terms", type: "textarea", label: bi("Payment milestones (optional)", "ادائیگی کے مراحل (اختیاری)") },
  ],
  clauses: [
    cl("engage", "The Company engages the Contractor to deliver: {{project}}, by {{deadline|date}}.", "ادارہ ٹھیکیدار کو {{deadline|date}} تک یہ کام سونپتا ہے: {{project}}۔"),
    cl("fee", `The Company shall pay the Contractor a total fee of ${rs("fee").en}.`, `ادارہ ٹھیکیدار کو کل ${rs("fee").ur} فیس ادا کرے گا۔`),
    cl("ms", "Payments shall be made as follows: {{milestones}}", "ادائیگیاں اس طرح ہوں گی: {{milestones}}", { field: "milestones", op: "truthy" }),
    cl("status", "The Contractor is an independent contractor, decides how, when and where to do the work, uses their own equipment, may work for others, and is responsible for their own taxes. Nothing creates an employment, partnership or agency relationship.", "ٹھیکیدار آزاد ٹھیکیدار ہے، کام کا طریقہ، وقت اور جگہ خود طے کرتا ہے، اپنے آلات استعمال کرتا ہے، دوسروں کے لیے کام کر سکتا ہے، اور اپنے ٹیکسوں کا خود ذمہ دار ہے۔ اس سے ملازمت، شراکت یا ایجنسی کا تعلق قائم نہیں ہوتا۔"),
    cl("ip", "On payment, all rights in the deliverables pass to the Company. The Contractor confirms the work is original and does not infringe anyone's rights.", "ادائیگی پر کام کے تمام حقوق ادارے کو منتقل ہو جائیں گے۔ ٹھیکیدار تصدیق کرتا ہے کہ کام اصلی ہے اور کسی کے حقوق کی خلاف ورزی نہیں کرتا۔"),
    cl("conf", "The Contractor shall keep the Company's confidential information secret.", "ٹھیکیدار ادارے کی خفیہ معلومات راز میں رکھے گا۔"),
    cl("end", "Either party may terminate by 15 days' written notice; work accepted up to termination shall be paid for pro rata.", "کوئی بھی فریق 15 دن کے تحریری نوٹس سے معاہدہ ختم کر سکتا ہے؛ اختتام تک قبول شدہ کام کی متناسب ادائیگی کی جائے گی۔"),
  ],
});

/* ---------------- Employment ---------------- */
const employment = bizDeed({
  docSlug: "employment-agreement", name: { en: "Employment Agreement", ur: "ملازمت کا معاہدہ" },
  desc: ["Hire an employee: job, salary, hours, probation, leave, confidentiality and notice.", "ملازم رکھیں: عہدہ، تنخواہ، اوقات، آزمائشی مدت، چھٹیاں، رازداری اور نوٹس۔"],
  basis: CONTRACT_BASIS + " Provincial labour laws apply (e.g. Punjab/Sindh Terms of Employment (Standing Orders) laws, minimum wage notifications, EOBI, provincial social security, Factories/Shops and Establishments laws on hours and leave). Reviewing lawyer: confirm statutory minimums (wage, leave, notice) for the province and sector.",
  a: ["Employer", "آجر"], b: ["Employee", "ملازم"],
  middle: [{ key: "terms", title: bi("Job and pay", "ملازمت اور تنخواہ") }],
  fields: [
    { key: "position", section: "terms", type: "text", required: true, label: bi("Job title", "عہدہ") },
    { key: "duties", section: "terms", type: "textarea", required: true, label: bi("Main duties", "بنیادی فرائض") },
    { key: "workplace", section: "terms", type: "text", required: true, label: bi("Place of work", "جائے ملازمت") },
    { key: "start_date", section: "terms", type: "date", required: true, label: bi("Start date", "آغاز کی تاریخ") },
    amount("salary", "terms", bi("Gross monthly salary (PKR)", "مجموعی ماہانہ تنخواہ (روپے)")),
    { key: "probation_months", section: "terms", type: "number", required: true, validation: { min: 0, max: 6 }, label: bi("Probation (months, 0 for none)", "آزمائشی مدت (مہینے، نہ ہو تو 0)") },
    { key: "hours", section: "terms", type: "text", required: true, label: bi("Working hours", "اوقاتِ کار"), placeholder: "e.g. 9 am – 5 pm, Monday to Friday" },
    { key: "annual_leave", section: "terms", type: "number", required: true, validation: { min: 0, max: 60 }, label: bi("Annual paid leave (days)", "سالانہ تنخواہ دار چھٹیاں (دن)"), placeholder: "14" },
    { key: "notice_days", section: "terms", type: "number", required: true, validation: { min: 0, max: 90 }, label: bi("Notice period after probation (days)", "آزمائشی مدت کے بعد نوٹس کی مدت (دن)"), placeholder: "30" },
  ],
  clauses: [
    cl("appoint", "The Employer employs the Employee as {{position}} at {{workplace}} from {{start_date|date}}. The Employee's main duties are: {{duties}}, and other reasonable duties assigned from time to time.", "آجر ملازم کو {{start_date|date}} سے {{workplace}} پر بطور {{position}} ملازم رکھتا ہے۔ ملازم کے بنیادی فرائض یہ ہیں: {{duties}}، اور وقتاً فوقتاً سونپے گئے دیگر معقول فرائض۔"),
    cl("probation", "The first {{probation_months}} month(s) are probation, during which either party may end the employment by 7 days' notice.", "پہلے {{probation_months}} ماہ آزمائشی مدت ہوں گے، جس کے دوران کوئی بھی فریق 7 دن کے نوٹس سے ملازمت ختم کر سکتا ہے۔", { field: "probation_months", op: "gt", value: 0 }),
    cl("salary", `Salary. The Employee shall be paid a gross salary of ${rs("salary").en} per month, by the 7th of the following month, by bank transfer, subject to deduction of income tax and statutory contributions.`, `تنخواہ۔ ملازم کو ${rs("salary").ur} ماہانہ مجموعی تنخواہ، اگلے ماہ کی 7 تاریخ تک بذریعہ بینک منتقلی، انکم ٹیکس اور قانونی کٹوتیوں کے بعد ادا کی جائے گی۔`),
    cl("hours", "Hours. Normal working hours are {{hours}}. Overtime and weekly holidays shall be as required by the applicable labour law.", "اوقات۔ معمول کے اوقاتِ کار {{hours}} ہیں۔ اوور ٹائم اور ہفتہ وار تعطیلات قابلِ اطلاق لیبر قانون کے مطابق ہوں گی۔"),
    cl("leave", "Leave. The Employee is entitled to {{annual_leave}} days' paid annual leave, and to sick, casual and public holidays as provided by law and company policy.", "چھٹیاں۔ ملازم {{annual_leave}} دن کی سالانہ تنخواہ دار چھٹی، اور قانون و کمپنی پالیسی کے مطابق بیماری، اتفاقی اور عام تعطیلات کا حقدار ہے۔"),
    cl("statutory", "The Employer shall register the Employee for EOBI and provincial social security where applicable.", "آجر جہاں لاگو ہو ملازم کو ای او بی آئی اور صوبائی سوشل سکیورٹی میں رجسٹر کروائے گا۔"),
    cl("conf", "Confidentiality. The Employee shall not disclose the Employer's confidential information during or after employment, and work produced in the course of employment belongs to the Employer.", "رازداری۔ ملازم ملازمت کے دوران یا بعد آجر کی خفیہ معلومات ظاہر نہیں کرے گا، اور ملازمت کے دوران تیار کردہ کام آجر کی ملکیت ہوگا۔"),
    cl("notice", "Termination. After probation, either party may end the employment by {{notice_days}} days' written notice or salary in lieu, without prejudice to termination for misconduct in accordance with law.", "اختتام۔ آزمائشی مدت کے بعد کوئی بھی فریق {{notice_days}} دن کے تحریری نوٹس یا اس کے بدلے تنخواہ دے کر ملازمت ختم کر سکتا ہے، اور قانون کے مطابق بدعنوانی پر برطرفی متاثر نہیں ہوگی۔"),
    cl("return", "On leaving, the Employee shall return all property and documents of the Employer, and the Employer shall settle all dues and issue an experience certificate.", "ملازمت چھوڑنے پر ملازم آجر کی تمام املاک اور دستاویزات واپس کرے گا، اور آجر تمام واجبات ادا کر کے تجربے کا سرٹیفکیٹ جاری کرے گا۔"),
  ],
});

/* ---------------- Business sale ---------------- */
const businessSale = bizDeed({
  docSlug: "business-sale-agreement", name: { en: "Business Sale Agreement", ur: "کاروبار کی فروخت کا معاہدہ" },
  desc: ["Sell a running business (shop, firm) with its stock, equipment and goodwill.", "چلتا ہوا کاروبار (دکان، فرم) اس کے اسٹاک، سامان اور ساکھ سمیت فروخت کریں۔"],
  basis: CONTRACT_BASIS + " Sale of Goods Act, 1930 (stock and equipment); premises lease/rent requires landlord consent; tax registrations and licences are generally not transferable. Reviewing lawyer: due diligence on liabilities.",
  a: ["Seller", "فروخت کنندہ"], b: ["Buyer", "خریدار"],
  middle: [{ key: "terms", title: bi("The business and price", "کاروبار اور قیمت") }],
  fields: [
    { key: "business_name", section: "terms", type: "text", required: true, label: bi("Business name", "کاروبار کا نام") },
    { key: "business_address", section: "terms", type: "textarea", required: true, label: bi("Business address", "کاروبار کا پتہ") },
    { key: "assets", section: "terms", type: "textarea", required: true, label: bi("What is included (stock, equipment, goodwill, name)", "کیا شامل ہے (اسٹاک، سامان، ساکھ، نام)") },
    amount("price", "terms", bi("Total price (PKR)", "کل قیمت (روپے)")),
    { key: "payment", section: "terms", type: "text", required: true, label: bi("Payment schedule", "ادائیگی کا شیڈول") },
    { key: "handover_date", section: "terms", type: "date", required: true, label: bi("Handover date", "حوالگی کی تاریخ") },
    { key: "non_compete_years", section: "terms", type: "number", required: true, validation: { min: 0, max: 5 }, label: bi("Seller won't compete nearby for (years, 0 for none)", "فروخت کنندہ قریب میں مقابلہ نہیں کرے گا (سال، نہ ہو تو 0)") },
  ],
  clauses: [
    cl("sale", "The Seller sells and the Buyer buys the business known as \"{{business_name}}\" at {{business_address}}, including: {{assets}} (the \"Business\").", "فروخت کنندہ \"{{business_name}}\" کے نام سے {{business_address}} پر واقع کاروبار بشمول {{assets}} (\"کاروبار\") فروخت کرتا ہے اور خریدار خریدتا ہے۔"),
    cl("price", `The price is ${rs("price").en}, payable as follows: {{payment}}.`, `قیمت ${rs("price").ur} ہے، جو اس طرح ادا کی جائے گی: {{payment}}۔`),
    cl("handover", "The Seller shall hand over the Business as a going concern on {{handover_date|date}}, with an inventory signed by both parties.", "فروخت کنندہ {{handover_date|date}} کو کاروبار چلتی حالت میں، دونوں فریقین کی دستخط شدہ فہرستِ اشیاء کے ساتھ حوالے کرے گا۔"),
    cl("liabilities", "All debts, taxes, salaries and liabilities of the Business up to the handover date remain the Seller's responsibility, and the Seller indemnifies the Buyer against them.", "حوالگی کی تاریخ تک کاروبار کے تمام قرضے، ٹیکس، تنخواہیں اور واجبات فروخت کنندہ کی ذمہ داری رہیں گے، اور فروخت کنندہ ان کے خلاف خریدار کو ضمانت دیتا ہے۔"),
    cl("premises", "Where the Business is run from rented premises, the Seller shall co-operate in obtaining the landlord's consent to a new tenancy in the Buyer's name.", "اگر کاروبار کرایہ کی جگہ پر چلتا ہے تو فروخت کنندہ خریدار کے نام نئی کرایہ داری کے لیے مالک مکان کی رضامندی حاصل کرنے میں تعاون کرے گا۔"),
    cl("noncompete", "For {{non_compete_years}} year(s) after handover, the Seller shall not run a similar business within the same market area.", "حوالگی کے بعد {{non_compete_years}} سال تک فروخت کنندہ اسی بازار کے علاقے میں ملتا جلتا کاروبار نہیں کرے گا۔", { field: "non_compete_years", op: "gt", value: 0 }),
  ],
});

export const BUSINESS_2: LibraryTemplate[] = [partnership, dissolution, mou, service, contractor, employment, businessSale];
