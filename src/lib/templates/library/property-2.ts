import type { FieldDef } from "@/lib/engine";
import {
  amount, bi, cl, describe, executionFields, executionSection, person, PROPERTY_TYPES, rs, SEED_TAG, twoPartyDeed, type LibraryTemplate,
} from "./common";
import { RENT_BASIS, rentAgreement, saleAgreement } from "./property";

const PROPERTY_BASIS =
  "Transfer of Property Act, 1882; Registration Act, 1908 (s. 17 — compulsory registration of non-testamentary instruments transferring interests in immovable property of value Rs. 100 or more); Stamp Act, 1899 as amended provincially; provincial land revenue laws (mutation). Reviewing lawyer: confirm registration, stamp duty, capital value tax/advance tax and mutation steps for the province and property type.";

const propertyFields = (section: string, prefix = ""): FieldDef[] => [
  { key: `${prefix}property_type`, section, type: "select", required: true, label: bi("Type of property", "جائیداد کی قسم"), options: PROPERTY_TYPES },
  { key: `${prefix}property_description`, section, type: "textarea", required: true, validation: { minLength: 10, maxLength: 800 },
    label: bi("Full description (address, plot/house no., khasra/khewat/khatooni no., society/scheme)", "مکمل تفصیل (پتہ، پلاٹ/مکان نمبر، خسرہ/کھیوٹ/کھتونی نمبر، سوسائٹی/اسکیم)") },
  { key: `${prefix}area`, section, type: "text", required: true, label: bi("Area", "رقبہ"), placeholder: "e.g. 10 marla" },
  { key: `${prefix}district`, section, type: "text", required: true, label: bi("District", "ضلع") },
];
const propertyText = (prefix = "") => ({
  en: `the {{${prefix}property_type}} measuring {{${prefix}area}}, described as {{${prefix}property_description}}, District {{${prefix}district}}`,
  ur: `{{${prefix}property_type}} رقبہ {{${prefix}area}}، جس کی تفصیل {{${prefix}property_description}}، ضلع {{${prefix}district}} ہے`,
});

/* ---------------- Gift deed (hiba) ---------------- */
const gift = twoPartyDeed({
  docSlug: "property-gift-deed", name: bi("Property Gift Deed", "ہبہ نامہ"),
  desc: bi("Gift a property to a family member or another person, recording declaration, acceptance and delivery of possession.",
    "کسی عزیز یا دوسرے شخص کو جائیداد ہبہ کریں: اعلان، قبولیت اور قبضے کی حوالگی کے اندراج کے ساتھ۔"),
  basis: PROPERTY_BASIS + " Gift (hiba): Transfer of Property Act, 1882, ss. 122–129 (s. 129 saves rules of Muhammadan law); under Muslim personal law a valid hiba requires declaration, acceptance and delivery of possession. Registration and mutation requirements for gifts between close relatives vary by province — confirm stamp duty exemptions.",
  formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
  first: { key: "donor", en: "Donor", ur: "واہب" }, second: { key: "donee", en: "Donee", ur: "موہوب لہ" },
  middleSections: [{ key: "property", title: bi("The property", "جائیداد") }],
  fields: [
    ...propertyFields("property"),
    { key: "relationship", section: "property", type: "text", required: true, label: bi("Donee's relation to the donor", "موہوب لہ کا واہب سے رشتہ"), placeholder: "e.g. son" },
    { key: "title_basis", section: "property", type: "text", required: true, label: bi("Donor's ownership is based on", "واہب کی ملکیت کی بنیاد"), placeholder: "e.g. registered sale deed No. 1234 dated 01-02-2015" },
    amount("market_value", "property", bi("Estimated market value (PKR, for stamp duty)", "اندازاً بازاری قیمت (روپے، اسٹامپ ڈیوٹی کے لیے)")),
  ],
  clauses: [
    cl("owner", `The Donor is the absolute owner in possession of ${propertyText().en} (the "Property"), on the basis of {{title_basis}}.`, `واہب ${propertyText().ur} ("جائیداد") کا بربنائے {{title_basis}} مکمل مالک و قابض ہے۔`),
    cl("love", "Out of natural love and affection for the Donee, who is the Donor's {{relationship}}, and without any consideration, the Donor hereby gifts the Property to the Donee absolutely, together with all rights attached to it.",
      "موہوب لہ، جو واہب کے {{relationship}} ہیں، سے فطری محبت و شفقت کی بنا پر اور بغیر کسی معاوضے کے، واہب بذریعہ ہذا جائیداد اس سے وابستہ تمام حقوق کے ساتھ مکمل طور پر موہوب لہ کو ہبہ کرتا ہے۔"),
    cl("accept", "The Donee has accepted the gift.", "موہوب لہ نے ہبہ قبول کر لیا ہے۔"),
    cl("possession", "The Donor has today delivered possession of the Property to the Donee, and the Donor and the Donor's heirs shall have no right, title or interest in it.",
      "واہب نے آج جائیداد کا قبضہ موہوب لہ کے حوالے کر دیا ہے، اور اب واہب یا اس کے ورثاء کا اس میں کوئی حق، ملکیت یا مفاد نہیں ہوگا۔"),
    cl("value", `For the purposes of stamp duty, the market value of the Property is estimated at ${rs("market_value").en}.`, `اسٹامپ ڈیوٹی کی غرض سے جائیداد کی بازاری قیمت کا تخمینہ ${rs("market_value").ur} ہے۔`),
    cl("clear", "The Donor declares that the Property is free from all encumbrances and disputes, and undertakes to sign any document needed to complete its mutation and transfer in the Donee's name.",
      "واہب اقرار کرتا ہے کہ جائیداد ہر قسم کے بار اور تنازعہ سے پاک ہے، اور موہوب لہ کے نام انتقال و منتقلی مکمل کرنے کے لیے درکار ہر دستاویز پر دستخط کرنے کا عہد کرتا ہے۔"),
  ],
});

/* ---------------- Exchange ---------------- */
const exchange = twoPartyDeed({
  docSlug: "property-exchange-agreement", name: bi("Property Exchange Agreement", "تبادلۂ جائیداد کا معاہدہ"),
  desc: bi("Swap one property for another, with any difference in value paid in cash.", "ایک جائیداد کا دوسری سے تبادلہ، قیمت کے فرق کی نقد ادائیگی کے ساتھ۔"),
  basis: PROPERTY_BASIS + " Exchange: Transfer of Property Act, 1882, ss. 118–121.",
  formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
  first: { key: "first", en: "First Party", ur: "فریقِ اول" }, second: { key: "second", en: "Second Party", ur: "فریقِ دوم" },
  middleSections: [{ key: "prop_a", title: bi("First party's property", "فریقِ اول کی جائیداد") }, { key: "prop_b", title: bi("Second party's property", "فریقِ دوم کی جائیداد") },
    { key: "terms", title: bi("Terms", "شرائط") }],
  fields: [
    ...propertyFields("prop_a", "a_"), ...propertyFields("prop_b", "b_"),
    { key: "balance_payer", section: "terms", type: "radio", required: true, label: bi("Difference in value", "قیمت کا فرق"), options: [
      { value: "none", label: bi("No payment — equal exchange", "کوئی ادائیگی نہیں — برابر کا تبادلہ") },
      { value: "first", label: bi("First party pays a difference", "فریقِ اول فرق ادا کرے گا") },
      { value: "second", label: bi("Second party pays a difference", "فریقِ دوم فرق ادا کرے گا") },
    ] },
    { key: "balance_amount", section: "terms", type: "currency", validation: { min: 1 }, label: bi("Difference amount (PKR)", "فرق کی رقم (روپے)"),
      showWhen: { field: "balance_payer", op: "neq", value: "none" }, requiredWhen: { field: "balance_payer", op: "neq", value: "none" } },
    { key: "completion_date", section: "terms", type: "date", required: true, label: bi("Transfers and possession to be completed by", "منتقلی اور قبضے کی تکمیل کی تاریخ") },
  ],
  clauses: [
    cl("a", `The First Party is the owner of ${propertyText("a_").en} ("Property A").`, `فریقِ اول ${propertyText("a_").ur} ("جائیداد الف") کا مالک ہے۔`),
    cl("b", `The Second Party is the owner of ${propertyText("b_").en} ("Property B").`, `فریقِ دوم ${propertyText("b_").ur} ("جائیداد ب") کا مالک ہے۔`),
    cl("swap", "The parties agree to exchange Property A for Property B, each transferring full ownership and vacant possession of their property to the other.", "فریقین جائیداد الف کا جائیداد ب سے تبادلہ کرنے پر متفق ہیں، اور ہر فریق اپنی جائیداد کی مکمل ملکیت اور خالی قبضہ دوسرے کو منتقل کرے گا۔"),
    cl("equal", "The exchange is of equal value and no money is payable by either party.", "یہ تبادلہ مساوی قیمت کا ہے اور کسی فریق پر کوئی رقم واجب الادا نہیں۔", { field: "balance_payer", op: "eq", value: "none" }),
    cl("pay1", `The First Party shall pay the Second Party ${rs("balance_amount").en} as the difference in value, on or before completion.`, `فریقِ اول قیمت کے فرق کے طور پر فریقِ دوم کو ${rs("balance_amount").ur} تکمیل پر یا اس سے پہلے ادا کرے گا۔`, { field: "balance_payer", op: "eq", value: "first" }),
    cl("pay2", `The Second Party shall pay the First Party ${rs("balance_amount").en} as the difference in value, on or before completion.`, `فریقِ دوم قیمت کے فرق کے طور پر فریقِ اول کو ${rs("balance_amount").ur} تکمیل پر یا اس سے پہلے ادا کرے گا۔`, { field: "balance_payer", op: "eq", value: "second" }),
    cl("complete", "Both parties shall complete registration of the exchange, mutation and delivery of possession on or before {{completion_date|date}}, each bearing the costs of transfer of the property they receive unless otherwise agreed.",
      "دونوں فریق {{completion_date|date}} یا اس سے پہلے تبادلے کی رجسٹریشن، انتقال اور قبضے کی حوالگی مکمل کریں گے، اور جب تک کچھ اور طے نہ ہو ہر فریق اپنی وصول کردہ جائیداد کی منتقلی کے اخراجات برداشت کرے گا۔"),
    cl("warranty", "Each party warrants that its property is free from encumbrances, disputes and dues, and shall clear all taxes and bills up to the date of transfer.", "ہر فریق ضمانت دیتا ہے کہ اس کی جائیداد بار، تنازعہ اور واجبات سے پاک ہے، اور منتقلی کی تاریخ تک کے تمام ٹیکس اور بل ادا کرے گا۔"),
  ],
});

/* ---------------- Possession (qabza nama) ---------------- */
const possession = twoPartyDeed({
  docSlug: "property-possession-agreement", name: bi("Property Possession Agreement", "قبضہ نامہ"),
  desc: bi("Record the handing over of physical possession of a property, e.g. after a sale or allotment.", "جائیداد کے قبضے کی حوالگی کا اندراج، مثلاً فروخت یا الاٹمنٹ کے بعد۔"),
  basis: PROPERTY_BASIS + " A possession memorandum evidences delivery of possession; it does not by itself transfer title.",
  formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
  first: { key: "giver", en: "Handing Party", ur: "قبضہ دہندہ" }, second: { key: "receiver", en: "Receiving Party", ur: "قبضہ گیرندہ" },
  middleSections: [{ key: "property", title: bi("Property and possession", "جائیداد اور قبضہ") }],
  fields: [
    ...propertyFields("property"),
    { key: "basis", section: "property", type: "text", required: true, label: bi("Possession is given under", "قبضہ کس بنیاد پر دیا جا رہا ہے"), placeholder: "e.g. agreement to sell dated 1 November 2026" },
    { key: "possession_date", section: "property", type: "date", required: true, label: bi("Date possession handed over", "قبضے کی حوالگی کی تاریخ") },
    { key: "keys_items", section: "property", type: "textarea", label: bi("Keys, documents and items handed over (optional)", "حوالے کی گئی چابیاں، دستاویزات اور اشیاء (اختیاری)") },
  ],
  clauses: [
    cl("basis", `Under {{basis}}, the Handing Party has delivered to the Receiving Party vacant physical possession of ${propertyText().en} (the "Property") on {{possession_date|date}}.`,
      `{{basis}} کے تحت قبضہ دہندہ نے بتاریخ {{possession_date|date}} ${propertyText().ur} ("جائیداد") کا خالی قبضہ قبضہ گیرندہ کے حوالے کیا ہے۔`),
    cl("items", "The following were handed over with the Property: {{keys_items}}", "جائیداد کے ساتھ درج ذیل حوالے کیے گئے: {{keys_items}}", { field: "keys_items", op: "truthy" }),
    cl("dues", "All utility bills and dues up to the date of possession are the responsibility of the Handing Party, and thereafter of the Receiving Party.", "قبضے کی تاریخ تک کے تمام یوٹیلیٹی بل اور واجبات قبضہ دہندہ کی ذمہ داری ہیں، اور اس کے بعد قبضہ گیرندہ کی۔"),
    cl("acknowledge", "The Receiving Party acknowledges having received possession of the Property in satisfactory condition.", "قبضہ گیرندہ جائیداد کا قبضہ تسلی بخش حالت میں وصول کرنے کا اقرار کرتا ہے۔"),
    cl("not_title", "This memorandum records delivery of possession only and does not by itself transfer ownership.", "یہ تحریر صرف قبضے کی حوالگی کا اندراج ہے اور بذاتِ خود ملکیت منتقل نہیں کرتی۔"),
  ],
});

/* ---------------- Handover (end of tenancy / management) ---------------- */
const handover = twoPartyDeed({
  docSlug: "property-handover-agreement", name: bi("Property Handover Agreement", "حوالگیٔ جائیداد کا معاہدہ"),
  desc: bi("Record a property being handed back (e.g. at the end of a tenancy), its condition, meter readings and settlement of the deposit.",
    "جائیداد کی واپسی کا اندراج (مثلاً کرایہ داری کے اختتام پر): حالت، میٹر ریڈنگ اور زرِ ضمانت کا تصفیہ۔"),
  basis: RENT_BASIS, formalities: { witnesses: 2, lawyerReview: true },
  first: { key: "giver", en: "Outgoing Occupant", ur: "سابق قابض" }, second: { key: "receiver", en: "Owner", ur: "مالک" },
  middleSections: [{ key: "handover", title: bi("Handover details", "حوالگی کی تفصیل") }],
  fields: [
    { key: "premises_address", section: "handover", type: "textarea", required: true, label: bi("Address of the premises", "جگہ کا پتہ") },
    { key: "handover_date", section: "handover", type: "date", required: true, label: bi("Handover date", "حوالگی کی تاریخ") },
    { key: "meter_readings", section: "handover", type: "textarea", label: bi("Meter readings (electricity / gas / water) — optional", "میٹر ریڈنگ (بجلی / گیس / پانی) — اختیاری") },
    { key: "condition_notes", section: "handover", type: "textarea", label: bi("Condition and any damage noted (optional)", "حالت اور کسی نقصان کا اندراج (اختیاری)") },
    amount("deposit_refund", "handover", bi("Deposit refunded to occupant (PKR) — leave empty if none", "قابض کو واپس کیا گیا زرِ ضمانت (روپے) — نہ ہو تو خالی چھوڑیں"), false),
  ],
  clauses: [
    cl("handover", "On {{handover_date|date}} the Outgoing Occupant handed over vacant possession of {{premises_address}} (the \"Premises\") to the Owner, together with all keys.",
      "بتاریخ {{handover_date|date}} سابق قابض نے {{premises_address}} (\"جگہ\") کا خالی قبضہ تمام چابیوں سمیت مالک کے حوالے کیا۔"),
    cl("meters", "Meter readings at handover: {{meter_readings}}", "حوالگی کے وقت میٹر ریڈنگ: {{meter_readings}}", { field: "meter_readings", op: "truthy" }),
    cl("cond", "Condition at handover: {{condition_notes}}", "حوالگی کے وقت حالت: {{condition_notes}}", { field: "condition_notes", op: "truthy" }),
    cl("deposit", `The Owner has refunded ${rs("deposit_refund").en} to the Outgoing Occupant towards the security deposit.`, `مالک نے زرِ ضمانت کی مد میں ${rs("deposit_refund").ur} سابق قابض کو واپس کیے ہیں۔`, { field: "deposit_refund", op: "truthy" }),
    cl("settled", "Subject to any matters recorded above, the parties confirm that all claims between them relating to the occupation of the Premises are settled, except utility bills for the period before handover which remain the Outgoing Occupant's responsibility.",
      "اوپر درج امور کے تابع، فریقین تصدیق کرتے ہیں کہ جگہ پر قبضے سے متعلق ان کے درمیان تمام دعوے طے پا گئے ہیں، سوائے حوالگی سے پہلے کی مدت کے یوٹیلیٹی بلوں کے، جو سابق قابض کی ذمہ داری رہیں گے۔"),
  ],
});

/* ---------------- Property management ---------------- */
const management = twoPartyDeed({
  docSlug: "property-management-agreement", name: bi("Property Management Agreement", "جائیداد کے انتظام کا معاہدہ"),
  desc: bi("Appoint a manager or agent to find tenants, collect rent and look after your property for a fee.", "کرایہ دار تلاش کرنے، کرایہ وصول کرنے اور جائیداد کی دیکھ بھال کے لیے معاوضے پر منتظم مقرر کریں۔"),
  basis: "Contract Act, 1872 (agency ss. 182 onwards; ss. 73–74); Stamp Act, 1899 as amended provincially. " + RENT_BASIS,
  formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
  first: { key: "owner", en: "Owner", ur: "مالک" }, second: { key: "manager", en: "Manager", ur: "منتظم" },
  middleSections: [{ key: "terms", title: bi("Property and terms", "جائیداد اور شرائط") }],
  fields: [
    { key: "premises_address", section: "terms", type: "textarea", required: true, label: bi("Property address", "جائیداد کا پتہ") },
    { key: "fee_type", section: "terms", type: "radio", required: true, label: bi("Manager's fee", "منتظم کا معاوضہ"), options: [
      { value: "percent", label: bi("Percentage of rent collected", "وصول شدہ کرایہ کا فیصد") }, { value: "fixed", label: bi("Fixed monthly fee", "مقررہ ماہانہ فیس") },
    ] },
    { key: "fee_percent", section: "terms", type: "number", validation: { min: 1, max: 50 }, label: bi("Fee (% of rent)", "فیس (کرایہ کا %)"),
      showWhen: { field: "fee_type", op: "eq", value: "percent" }, requiredWhen: { field: "fee_type", op: "eq", value: "percent" } },
    { key: "fee_fixed", section: "terms", type: "currency", validation: { min: 1 }, label: bi("Monthly fee (PKR)", "ماہانہ فیس (روپے)"),
      showWhen: { field: "fee_type", op: "eq", value: "fixed" }, requiredWhen: { field: "fee_type", op: "eq", value: "fixed" } },
    { key: "remit_day", section: "terms", type: "number", required: true, validation: { min: 1, max: 28 }, label: bi("Rent passed to owner by (day of month)", "مالک کو کرایہ کی ادائیگی (مہینے کی تاریخ)"), placeholder: "15" },
    amount("repair_limit", "terms", bi("Repairs the manager may approve without asking (PKR)", "مرمت جو منتظم بغیر اجازت کروا سکتا ہے (روپے)")),
    { key: "start_date", section: "terms", type: "date", required: true, label: bi("Start date", "آغاز کی تاریخ") },
    { key: "notice_months", section: "terms", type: "number", required: true, validation: { min: 1, max: 6 }, label: bi("Notice to end (months)", "اختتام کا نوٹس (مہینے)"), placeholder: "1" },
  ],
  clauses: [
    cl("appoint", "The Owner appoints the Manager, from {{start_date|date}}, to manage the property at {{premises_address}} (the \"Property\").", "مالک {{start_date|date}} سے منتظم کو {{premises_address}} (\"جائیداد\") کے انتظام کے لیے مقرر کرتا ہے۔"),
    cl("duties", "The Manager shall find suitable tenants (subject to the Owner's approval of each tenant and the rent), prepare tenancy agreements, collect rent and dues, arrange routine maintenance, and keep the Owner informed of all material matters.",
      "منتظم موزوں کرایہ دار تلاش کرے گا (ہر کرایہ دار اور کرایہ کی مالک سے منظوری کے تابع)، کرایہ نامے تیار کرے گا، کرایہ و واجبات وصول کرے گا، معمول کی دیکھ بھال کا انتظام کرے گا، اور تمام اہم امور سے مالک کو آگاہ رکھے گا۔"),
    cl("remit", "The Manager shall pay the rent collected, less the agreed fee and approved expenses, to the Owner's bank account by the {{remit_day}} day of each month, with a monthly statement and receipts.",
      "منتظم وصول شدہ کرایہ، طے شدہ فیس اور منظور شدہ اخراجات منہا کر کے، ہر ماہ کی {{remit_day}} تاریخ تک ماہانہ گوشوارے اور رسیدوں کے ساتھ مالک کے بینک اکاؤنٹ میں ادا کرے گا۔"),
    cl("fee_p", "The Manager's fee shall be {{fee_percent}}% of the rent actually collected.", "منتظم کی فیس اصل وصول شدہ کرایہ کا {{fee_percent}} فیصد ہوگی۔", { field: "fee_type", op: "eq", value: "percent" }),
    cl("fee_f", `The Manager's fee shall be ${rs("fee_fixed").en} per month.`, `منتظم کی فیس ${rs("fee_fixed").ur} ماہانہ ہوگی۔`, { field: "fee_type", op: "eq", value: "fixed" }),
    cl("repairs", `The Manager may arrange repairs costing up to ${rs("repair_limit").en} per item without prior approval; larger expenses need the Owner's written approval.`, `منتظم فی مد ${rs("repair_limit").ur} تک کی مرمت بغیر پیشگی اجازت کروا سکتا ہے؛ اس سے زائد اخراجات کے لیے مالک کی تحریری منظوری درکار ہوگی۔`),
    cl("no_sale", "The Manager has no authority to sell, mortgage or otherwise transfer the Property, or to let it on terms not approved by the Owner.", "منتظم کو جائیداد فروخت، رہن یا کسی اور طرح منتقل کرنے، یا مالک کی غیر منظور شدہ شرائط پر کرایہ پر دینے کا کوئی اختیار نہیں۔"),
    cl("end", "Either party may end this agreement by {{notice_months}} month(s)' written notice. On termination the Manager shall hand over all keys, records, deposits and money held for the Owner.", "کوئی بھی فریق {{notice_months}} ماہ کے تحریری نوٹس سے یہ معاہدہ ختم کر سکتا ہے۔ اختتام پر منتظم مالک کی تمام چابیاں، ریکارڈ، ضمانتی رقوم اور رقم حوالے کرے گا۔"),
  ],
});

/* ---------------- Notices to tenants ---------------- */
function tenantNotice(docSlug: string, name: { en: string; ur: string }, desc: { en: string; ur: string }, fields: FieldDef[], body: ReturnType<typeof cl>[]): LibraryTemplate {
  return { docSlug, variantSlug: "standard", def: {
    documentName: bi(name.en, name.ur), variantName: bi("Standard", "معیاری"), documentDescriptionEn: desc.en, documentDescriptionUr: desc.ur,
    languages: ["en", "ur"], legalBasis: RENT_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "landlord", title: bi("Landlord (sender)", "مالک مکان (بھیجنے والا)") }, { key: "details", title: bi("Notice details", "نوٹس کی تفصیل") }, executionSection],
    fields: [...person("landlord", "landlord", { phone: "optional" }),
      { key: "tenant_name", section: "details", type: "text", required: true, label: bi("Tenant's name", "کرایہ دار کا نام") },
      { key: "premises_address", section: "details", type: "textarea", required: true, label: bi("Rented premises", "کرایہ کی جگہ") },
      ...fields, ...executionFields()],
    clauses: [
      { key: "title", kind: "title", body: { en: name.en.toUpperCase(), ur: name.ur } },
      { key: "to", kind: "preamble", numbered: false, body: {
        en: `Date: {{execution_date|date}}\n\nTo: {{tenant_name}}\n{{premises_address}}\n\nFrom: ${describe("landlord").en}`,
        ur: `تاریخ: {{execution_date|date}}\n\nبنام: {{tenant_name}}\n{{premises_address}}\n\nمنجانب: ${describe("landlord").ur}` } },
      ...body,
      { key: "sign", kind: "signature_block", body: { en: "______________________\n{{landlord_name}}\nLandlord", ur: "______________________\n{{landlord_name}}\nمالک مکان" } },
    ],
  } };
}

const rentIncrease = tenantNotice("rent-increase-notice", { en: "Rent Increase Notice", ur: "اضافۂ کرایہ کا نوٹس" },
  { en: "Tell a tenant in writing that the rent will increase from a date, in line with the tenancy agreement.", ur: "کرایہ دار کو تحریری طور پر مطلع کریں کہ کرایہ نامے کے مطابق فلاں تاریخ سے کرایہ بڑھے گا۔" },
  [
    amount("current_rent", "details", bi("Current monthly rent (PKR)", "موجودہ ماہانہ کرایہ (روپے)")),
    amount("new_rent", "details", bi("New monthly rent (PKR)", "نیا ماہانہ کرایہ (روپے)")),
    { key: "effective_date", section: "details", type: "date", required: true, validation: { notPast: true }, label: bi("New rent applies from", "نیا کرایہ کب سے لاگو"), },
    { key: "basis", section: "details", type: "text", label: bi("Basis (optional)", "بنیاد (اختیاری)"), placeholder: "e.g. clause 4 of the rent agreement dated 1 Dec 2025" },
  ],
  [
    cl("current", `You occupy the above premises as my tenant at a monthly rent of ${rs("current_rent").en}.`, `آپ مندرجہ بالا جگہ میں ${rs("current_rent").ur} ماہانہ کرایہ پر میرے کرایہ دار ہیں۔`),
    cl("increase", `Please note that with effect from {{effective_date|date}} the monthly rent shall be ${rs("new_rent").en}.`, `براہِ کرم نوٹ فرمائیں کہ {{effective_date|date}} سے ماہانہ کرایہ ${rs("new_rent").ur} ہوگا۔`),
    cl("basis", "This increase is made in accordance with {{basis}}.", "یہ اضافہ {{basis}} کے مطابق کیا جا رہا ہے۔", { field: "basis", op: "truthy" }),
    cl("other", "All other terms of your tenancy remain unchanged. If you do not wish to continue on these terms, please inform me in writing in accordance with the notice period in your tenancy agreement.", "آپ کی کرایہ داری کی دیگر تمام شرائط بدستور رہیں گی۔ اگر آپ ان شرائط پر جاری نہیں رکھنا چاہتے تو کرایہ نامے میں درج نوٹس کی مدت کے مطابق مجھے تحریری طور پر مطلع کریں۔"),
  ]);

const eviction = tenantNotice("eviction-notice", { en: "Eviction Notice", ur: "بے دخلی کا نوٹس" },
  { en: "Notice to a tenant to vacate on specified grounds (default in rent, misuse, personal need, expiry), before filing for eviction.", ur: "مخصوص وجوہات (کرایہ کی نادہندگی، غلط استعمال، ذاتی ضرورت، مدت کا اختتام) پر کرایہ دار کو جگہ خالی کرنے کا نوٹس، بے دخلی کی درخواست سے پہلے۔" },
  [
    { key: "ground", section: "details", type: "select", required: true, label: bi("Ground for eviction", "بے دخلی کی وجہ"), options: [
      { value: "default", label: bi("default in payment of rent", "کرایہ کی ادائیگی میں نادہندگی") },
      { value: "expiry", label: bi("expiry of the tenancy period", "مدتِ کرایہ داری کا اختتام") },
      { value: "personal_need", label: bi("bona fide personal need of the landlord", "مالک کی حقیقی ذاتی ضرورت") },
      { value: "misuse", label: bi("misuse of / damage to the premises or breach of the agreement", "جگہ کا غلط استعمال / نقصان یا معاہدے کی خلاف ورزی") },
    ] },
    { key: "ground_details", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Facts supporting the ground", "وجہ کی تائید میں حقائق") },
    { key: "vacate_by", section: "details", type: "date", required: true, validation: { notPast: true }, label: bi("Vacate by", "جگہ خالی کرنے کی تاریخ") },
  ],
  [
    cl("tenant", "You are a tenant of the above premises under me.", "آپ مندرجہ بالا جگہ میں میرے کرایہ دار ہیں۔"),
    cl("ground", "You are hereby required to vacate the premises on the ground of {{ground}}, namely: {{ground_details}}", "آپ سے بذریعہ ہذا {{ground}} کی بنیاد پر جگہ خالی کرنے کا مطالبہ کیا جاتا ہے، یعنی: {{ground_details}}"),
    cl("vacate", "You are called upon to hand over vacant and peaceful possession of the premises on or before {{vacate_by|date}}, after clearing all rent and utility dues.", "آپ سے مطالبہ کیا جاتا ہے کہ تمام کرایہ اور یوٹیلیٹی واجبات ادا کر کے {{vacate_by|date}} یا اس سے پہلے جگہ کا خالی اور پُرامن قبضہ حوالے کریں۔"),
    cl("legal", "If you fail to do so, I shall file an eviction application before the competent Rent Tribunal / Rent Controller and seek recovery of dues and costs, without further notice.", "بصورتِ دیگر میں مزید کسی نوٹس کے بغیر مجاز رینٹ ٹربیونل / رینٹ کنٹرولر کے سامنے بے دخلی کی درخواست دائر کروں گا/گی اور واجبات و اخراجات کی وصولی کا مطالبہ کروں گا/گی۔"),
  ]);

export const PROPERTY_2: LibraryTemplate[] = [
  rentAgreement("residential", "house-lease-agreement", { en: "House Lease Agreement", ur: "مکان کا پٹہ نامہ" }),
  saleAgreement("property-sale-agreement", { en: "Property Sale Agreement", ur: "جائیداد کی فروخت کا معاہدہ" }),
  possession, management, gift, exchange, rentIncrease, eviction, handover,
];
