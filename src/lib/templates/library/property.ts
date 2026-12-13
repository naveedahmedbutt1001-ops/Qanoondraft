import type { ClauseDef, FieldDef } from "@/lib/engine";
import {
  amount, bi, describe, executionFields, executionSection, person, PROPERTY_TYPES, rs, SEED_TAG,
  witnessClause, witnessFields, witnessSection, type LibraryTemplate,
} from "./common";

export const RENT_BASIS =
  "Contract Act, 1872; Transfer of Property Act, 1882 (leases, ss. 105 onwards); applicable provincial rent law, e.g. Punjab Rented Premises Act, 2009 (tenancy agreements to be in writing and a copy filed with the Rent Registrar), Sindh Rented Premises Ordinance, 1979, Islamabad Rent Restriction Ordinance, 2001, Khyber Pakhtunkhwa Rented Premises Act, 2019; tenant registration with police under provincial/ICT rules. Stamp duty on leases varies by province and amount — confirm. Reviewing lawyer: verify which provincial law applies and its registration/filing steps.";

/* ======================= Rent agreements ======================= */

type RentKind = "residential" | "commercial" | "shop";

export function rentAgreement(kind: RentKind, docSlug: string, nameOverride?: { en: string; ur: string }): LibraryTemplate {
  const isRes = kind === "residential";
  const name = nameOverride ?? { residential: bi("Residential Rent Agreement", "رہائشی کرایہ نامہ"), commercial: bi("Commercial Rent Agreement", "تجارتی کرایہ نامہ"), shop: bi("Shop Rent Agreement", "دکان کا کرایہ نامہ") }[kind];
  const fields: FieldDef[] = [
    ...person("landlord", "landlord", { phone: "optional" }),
    ...person("tenant", "tenant", { phone: "optional" }),
    ...(isRes ? [] : [{ key: "business", section: "tenant", type: "text" as const, required: true, label: bi("Business to be carried on", "کیا جانے والا کاروبار"), placeholder: "e.g. general store" }]),
    { key: "property_type", section: "premises", type: "select", required: true, label: bi("Type of premises", "جگہ کی قسم"),
      options: PROPERTY_TYPES.filter((o) => (isRes ? ["house", "flat", "other"] : kind === "shop" ? ["shop"] : ["office", "shop", "other"]).includes(o.value)) },
    { key: "premises_address", section: "premises", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Full address of the premises", "جگہ کا مکمل پتہ") },
    { key: "premises_description", section: "premises", type: "text", label: bi("Description (portion, floor, rooms) — optional", "تفصیل (حصہ، منزل، کمرے) — اختیاری"), placeholder: "e.g. ground floor, 3 bedrooms" },
    amount("monthly_rent", "money", bi("Monthly rent (PKR)", "ماہانہ کرایہ (روپے)")),
    { key: "rent_due_day", section: "money", type: "number", required: true, validation: { min: 1, max: 28 }, label: bi("Rent due by (day of each month)", "کرایہ ہر ماہ کی کس تاریخ تک واجب الادا"), placeholder: "10" },
    amount("security_deposit", "money", bi("Security deposit (PKR, refundable)", "زرِ ضمانت (روپے، قابلِ واپسی)")),
    { key: "start_date", section: "term", type: "date", required: true, label: bi("Tenancy starts on", "کرایہ داری کا آغاز") },
    { key: "term_months", section: "term", type: "number", required: true, validation: { min: 1, max: 120 }, label: bi("Period (months)", "مدت (مہینے)"), placeholder: "11" },
    { key: "increase_percent", section: "term", type: "number", required: true, validation: { min: 0, max: 100 }, label: bi("Rent increase on renewal (%)", "تجدید پر کرایہ میں اضافہ (%)"), placeholder: "10" },
    { key: "notice_months", section: "term", type: "number", required: true, validation: { min: 1, max: 6 }, label: bi("Notice period to end early (months)", "قبل از وقت ختم کرنے کا نوٹس (مہینے)"), placeholder: "1" },
    { key: "utilities_by", section: "term", type: "radio", required: true, label: bi("Utility bills paid by", "یوٹیلیٹی بل کون ادا کرے گا"), options: [
      { value: "tenant", label: bi("Tenant", "کرایہ دار") }, { value: "landlord", label: bi("Landlord", "مالک مکان") },
    ] },
    { key: "fixtures", section: "term", type: "textarea", label: bi("Fixtures and fittings handed over (optional)", "حوالے کیے گئے فکسچرز و فٹنگز (اختیاری)"), placeholder: "e.g. 2 ceiling fans, 1 geyser, kitchen cabinets" },
    { key: "special_terms", section: "term", type: "textarea", label: bi("Any other agreed terms (optional)", "کوئی اور طے شدہ شرائط (اختیاری)") },
    ...witnessFields, ...executionFields(),
  ];
  const L = isRes ? bi("Landlord", "مالک مکان") : bi("Landlord", "مالک");
  const useClause: ClauseDef = isRes
    ? { key: "use", kind: "clause", body: {
        en: "The Tenant shall use the Premises for residential purposes only, for the Tenant and the Tenant's family, and shall not use it for any commercial, illegal or immoral purpose.",
        ur: "کرایہ دار جگہ کو صرف اپنی اور اپنے اہلِ خانہ کی رہائش کے لیے استعمال کرے گا، اور اسے کسی تجارتی، غیر قانونی یا غیر اخلاقی مقصد کے لیے استعمال نہیں کرے گا۔" } }
    : { key: "use", kind: "clause", body: {
        en: "The Tenant shall use the Premises only for the business of {{business}}, shall obtain and maintain at the Tenant's cost all licences and registrations required for that business, and shall not use the Premises for any illegal or immoral purpose.",
        ur: "کرایہ دار جگہ کو صرف {{business}} کے کاروبار کے لیے استعمال کرے گا، اس کاروبار کے لیے درکار تمام لائسنس اور رجسٹریشن اپنے خرچ پر حاصل اور برقرار رکھے گا، اور جگہ کو کسی غیر قانونی یا غیر اخلاقی مقصد کے لیے استعمال نہیں کرے گا۔" } };

  return {
    docSlug, variantSlug: "standard",
    def: {
      documentName: name, variantName: bi("Standard", "معیاری"),
      documentDescriptionEn: isRes ? "Rent out a house or flat with clear terms on rent, deposit, period, utilities and notice."
        : "Rent out business premises with clear terms on rent, deposit, permitted business, period and notice.",
      documentDescriptionUr: isRes ? "مکان یا فلیٹ کرایہ پر دیں: کرایہ، زرِ ضمانت، مدت، یوٹیلیٹی اور نوٹس کی واضح شرائط کے ساتھ۔"
        : "کاروباری جگہ کرایہ پر دیں: کرایہ، زرِ ضمانت، کاروبار کی نوعیت، مدت اور نوٹس کی واضح شرائط کے ساتھ۔",
      languages: ["en", "ur"], legalBasis: RENT_BASIS, changeNotes: SEED_TAG,
      formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
      sections: [
        { key: "landlord", title: L }, { key: "tenant", title: bi("Tenant", "کرایہ دار") },
        { key: "premises", title: bi("The premises", "جگہ") }, { key: "money", title: bi("Rent and deposit", "کرایہ اور زرِ ضمانت") },
        { key: "term", title: bi("Period and terms", "مدت اور شرائط") }, witnessSection(), executionSection,
      ],
      fields,
      clauses: [
        { key: "title", kind: "title", body: { en: name.en.toUpperCase(), ur: name.ur } },
        { key: "parties", kind: "preamble", numbered: false, body: {
          en: `This ${name.en} is made at {{city}} on {{execution_date|date}} BETWEEN ${describe("landlord").en} (hereinafter called the "Landlord") of the one part, AND ${describe("tenant").en} (hereinafter called the "Tenant") of the other part.`,
          ur: `یہ ${name.ur} بمقام {{city}} بتاریخ {{execution_date|date}} ${describe("landlord").ur} (جسے آئندہ "مالک" کہا جائے گا) بطور فریقِ اول، اور ${describe("tenant").ur} (جسے آئندہ "کرایہ دار" کہا جائے گا) بطور فریقِ دوم کے درمیان طے پایا۔`,
        } },
        { key: "whereas", kind: "recital", numbered: false, body: {
          en: "WHEREAS the Landlord is the owner / lawful landlord of the {{property_type}} situated at {{premises_address}} {{premises_description?}} (hereinafter called the \"Premises\"), and has agreed to let it to the Tenant on the following terms:",
          ur: "چونکہ مالک {{premises_address}} {{premises_description?}} پر واقع {{property_type}} (جسے آئندہ \"جگہ\" کہا جائے گا) کا مالک / جائز مالکِ مکان ہے، اور اس نے اسے درج ذیل شرائط پر کرایہ دار کو کرایہ پر دینا منظور کیا ہے:",
        } },
        { key: "term", kind: "clause", body: {
          en: "The tenancy shall be for a period of {{term_months}} months commencing on {{start_date|date}}, and may be renewed by mutual written agreement.",
          ur: "کرایہ داری کی مدت {{start_date|date}} سے شروع ہو کر {{term_months}} ماہ ہوگی، اور باہمی تحریری رضامندی سے اس کی تجدید کی جا سکے گی۔" } },
        { key: "rent", kind: "clause", body: {
          en: `The monthly rent shall be ${rs("monthly_rent").en}, payable in advance on or before the {{rent_due_day}} day of each month, against a written receipt or by bank transfer to the Landlord's account.`,
          ur: `ماہانہ کرایہ ${rs("monthly_rent").ur} ہوگا، جو ہر ماہ کی {{rent_due_day}} تاریخ تک پیشگی، تحریری رسید کے عوض یا مالک کے بینک اکاؤنٹ میں منتقلی کے ذریعے ادا کیا جائے گا۔` } },
        { key: "deposit", kind: "clause", body: {
          en: `The Tenant has paid to the Landlord a security deposit of ${rs("security_deposit").en}, which carries no profit and shall be refunded to the Tenant on vacation and handing over of the Premises, after deduction of any unpaid rent, utility bills and the cost of repairing damage beyond normal wear and tear.`,
          ur: `کرایہ دار نے مالک کو ${rs("security_deposit").ur} بطور زرِ ضمانت ادا کیے ہیں، جن پر کوئی منافع نہیں ہوگا اور جو جگہ خالی کر کے حوالے کرنے پر، کسی بقایا کرایہ، یوٹیلیٹی بلوں اور معمول کی ٹوٹ پھوٹ سے زائد نقصان کی مرمت کے اخراجات منہا کر کے، کرایہ دار کو واپس کیے جائیں گے۔` } },
        { key: "increase", kind: "clause", includeWhen: { field: "increase_percent", op: "gt", value: 0 }, body: {
          en: "On any renewal, the rent shall be increased by {{increase_percent}}% unless the parties agree otherwise in writing.",
          ur: "کسی بھی تجدید پر، کرایہ میں {{increase_percent}} فیصد اضافہ ہوگا، الا یہ کہ فریقین تحریری طور پر کچھ اور طے کریں۔" } },
        { key: "util_t", kind: "clause", includeWhen: { field: "utilities_by", op: "eq", value: "tenant" }, body: {
          en: "The Tenant shall pay all electricity, gas, water, telephone and internet bills for the tenancy period on time and shall hand over paid bills on vacating.",
          ur: "کرایہ دار مدتِ کرایہ داری کے بجلی، گیس، پانی، ٹیلیفون اور انٹرنیٹ کے تمام بل بروقت ادا کرے گا اور جگہ خالی کرتے وقت ادا شدہ بل حوالے کرے گا۔" } },
        { key: "util_l", kind: "clause", includeWhen: { field: "utilities_by", op: "eq", value: "landlord" }, body: {
          en: "Utility bills for the Premises shall be paid by the Landlord.", ur: "جگہ کے یوٹیلیٹی بل مالک ادا کرے گا۔" } },
        useClause,
        { key: "sublet", kind: "clause", body: {
          en: "The Tenant shall not sublet, assign or part with possession of the Premises or any part of it without the Landlord's prior written consent.",
          ur: "کرایہ دار مالک کی پیشگی تحریری اجازت کے بغیر جگہ یا اس کا کوئی حصہ آگے کرایہ پر نہیں دے گا، منتقل نہیں کرے گا اور نہ ہی اس کا قبضہ کسی اور کو دے گا۔" } },
        { key: "repairs", kind: "clause", body: {
          en: "The Tenant shall keep the Premises clean and in good condition and shall carry out minor day-to-day repairs. Structural and major repairs shall be the Landlord's responsibility. The Tenant shall not make structural alterations without the Landlord's written consent.",
          ur: "کرایہ دار جگہ کو صاف اور اچھی حالت میں رکھے گا اور روزمرہ کی معمولی مرمت کرے گا۔ ڈھانچے سے متعلق اور بڑی مرمت مالک کی ذمہ داری ہوگی۔ کرایہ دار مالک کی تحریری اجازت کے بغیر ڈھانچے میں کوئی تبدیلی نہیں کرے گا۔" } },
        { key: "inspection", kind: "clause", body: {
          en: "The Landlord may inspect the Premises at a reasonable time after giving the Tenant reasonable prior notice.",
          ur: "مالک کرایہ دار کو مناسب پیشگی اطلاع دے کر مناسب وقت پر جگہ کا معائنہ کر سکے گا۔" } },
        { key: "registration", kind: "clause", body: {
          en: "Each party shall co-operate in completing any registration of this tenancy required by law, including filing with the Rent Registrar and registration of the Tenant with the local police where applicable, and the Tenant shall provide the information and documents needed for that purpose.",
          ur: "ہر فریق اس کرایہ داری کی قانوناً مطلوبہ رجسٹریشن مکمل کرنے میں تعاون کرے گا، بشمول جہاں لاگو ہو رینٹ رجسٹرار کے پاس اندراج اور مقامی پولیس کے پاس کرایہ دار کی رجسٹریشن، اور کرایہ دار اس مقصد کے لیے درکار معلومات اور دستاویزات فراہم کرے گا۔" } },
        { key: "fixtures", kind: "clause", includeWhen: { field: "fixtures", op: "truthy" }, body: {
          en: "The following fixtures and fittings have been handed over with the Premises and shall be returned in the same condition, subject to normal wear and tear: {{fixtures}}",
          ur: "جگہ کے ساتھ درج ذیل فکسچرز و فٹنگز حوالے کی گئی ہیں جو معمول کی ٹوٹ پھوٹ کے سوا اسی حالت میں واپس کی جائیں گی: {{fixtures}}" } },
        { key: "termination", kind: "clause", body: {
          en: "Either party may terminate this tenancy before the end of the period by giving the other {{notice_months}} month(s)' notice in writing. If the Tenant fails to pay rent for two consecutive months or breaches any material term, the Landlord may terminate the tenancy and seek recovery of possession in accordance with law.",
          ur: "کوئی بھی فریق دوسرے فریق کو {{notice_months}} ماہ کا تحریری نوٹس دے کر مدت ختم ہونے سے پہلے کرایہ داری ختم کر سکے گا۔ اگر کرایہ دار مسلسل دو ماہ کا کرایہ ادا نہ کرے یا کسی بنیادی شرط کی خلاف ورزی کرے تو مالک کرایہ داری ختم کر کے قانون کے مطابق قبضے کی واپسی کا مطالبہ کر سکے گا۔" } },
        { key: "handover", kind: "clause", body: {
          en: "On expiry or termination of the tenancy, the Tenant shall hand over vacant and peaceful possession of the Premises to the Landlord in the condition in which it was received, subject to normal wear and tear.",
          ur: "کرایہ داری کی مدت ختم ہونے یا اختتام پر، کرایہ دار جگہ کا خالی اور پُرامن قبضہ معمول کی ٹوٹ پھوٹ کے سوا اسی حالت میں مالک کے حوالے کرے گا جس حالت میں وصول کیا تھا۔" } },
        { key: "special", kind: "clause", includeWhen: { field: "special_terms", op: "truthy" }, body: {
          en: "The parties have also agreed: {{special_terms}}", ur: "فریقین نے یہ بھی طے کیا ہے: {{special_terms}}" } },
        { key: "testimonium", kind: "recital", numbered: false, body: {
          en: "IN WITNESS WHEREOF the parties have signed this agreement at {{city}}, {{province}} on the date first written above, in the presence of the following witnesses.",
          ur: "جس کے ثبوت میں فریقین نے یہ معاہدہ بمقام {{city}}، {{province}} مذکورہ بالا تاریخ کو درج ذیل گواہان کی موجودگی میں دستخط کیا۔" } },
        { key: "signatures", kind: "signature_block", body: {
          en: "______________________\nLANDLORD\n{{landlord_name}}\nCNIC: {{landlord_cnic}}\n\n______________________\nTENANT\n{{tenant_name}}\nCNIC: {{tenant_cnic}}",
          ur: "______________________\nمالک\n{{landlord_name}}\nشناختی کارڈ: {{landlord_cnic}}\n\n______________________\nکرایہ دار\n{{tenant_name}}\nشناختی کارڈ: {{tenant_cnic}}" } },
        witnessClause,
      ],
    },
  };
}

/* ======================= Agreement to Sell / Bayana ======================= */

export const SALE_BASIS =
  "Contract Act, 1872; Transfer of Property Act, 1882 (s. 54: a contract for sale does not itself create an interest in the property; s. 53-A part performance); Specific Relief Act, 1877 (specific performance); Registration Act, 1908 (s. 17 — check whether registration of the agreement is required/advisable in the province); Stamp Act, 1899 as amended provincially. Common local practice: forfeiture of earnest money on buyer default and return of double the earnest money on seller default — reviewing lawyer to confirm enforceability (penalty/liquidated damages, ss. 73–74 Contract Act).";

export function saleAgreement(docSlug: string, title: { en: string; ur: string }): LibraryTemplate {
  return {
    docSlug, variantSlug: "standard",
    def: {
      documentName: bi(title.en, title.ur), variantName: bi("Standard", "معیاری"),
      documentDescriptionEn: "Record a property deal: price, earnest money (bayana) paid, balance, dates and what happens if either side backs out.",
      documentDescriptionUr: "جائیداد کے سودے کا اندراج: قیمت، ادا شدہ بیعانہ، بقایا رقم، تاریخیں اور کسی فریق کے پیچھے ہٹنے کی صورت۔",
      languages: ["en", "ur"], legalBasis: SALE_BASIS, changeNotes: SEED_TAG,
      formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
      sections: [
        { key: "seller", title: bi("Seller", "فروخت کنندہ") }, { key: "buyer", title: bi("Buyer", "خریدار") },
        { key: "property", title: bi("The property", "جائیداد") }, { key: "price", title: bi("Price and payments", "قیمت اور ادائیگیاں") },
        witnessSection(), executionSection,
      ],
      fields: [
        ...person("seller", "seller", { phone: "optional" }), ...person("buyer", "buyer", { phone: "optional" }),
        { key: "property_type", section: "property", type: "select", required: true, label: bi("Type of property", "جائیداد کی قسم"), options: PROPERTY_TYPES },
        { key: "property_description", section: "property", type: "textarea", required: true, validation: { minLength: 10 },
          label: bi("Full description (address, plot/house no., khasra/khewat no., society/scheme)", "مکمل تفصیل (پتہ، پلاٹ/مکان نمبر، خسرہ/کھیوٹ نمبر، سوسائٹی/اسکیم)") },
        { key: "area", section: "property", type: "text", required: true, label: bi("Area", "رقبہ"), placeholder: "e.g. 5 marla / 10 kanal / 1,200 sq. ft." },
        { key: "district", section: "property", type: "text", required: true, label: bi("District", "ضلع") },
        { key: "title_basis", section: "property", type: "text", required: true, label: bi("Seller's ownership is based on", "فروخت کنندہ کی ملکیت کی بنیاد"), placeholder: "e.g. registered sale deed No. 1234 dated 01-02-2015 / mutation No. 567" },
        amount("total_price", "price", bi("Total sale price (PKR)", "کل قیمتِ فروخت (روپے)")),
        amount("earnest_money", "price", bi("Earnest money (bayana) paid today (PKR)", "آج ادا شدہ بیعانہ (روپے)")),
        { key: "earnest_mode", section: "price", type: "text", required: true, label: bi("How the earnest money was paid", "بیعانہ کی ادائیگی کا طریقہ"), placeholder: "e.g. cheque No. 123456 of HBL / bank transfer / cash" },
        { key: "balance_due_date", section: "price", type: "date", required: true, validation: { notPast: true }, label: bi("Balance to be paid by", "بقایا رقم کی ادائیگی کی آخری تاریخ") },
        { key: "possession", section: "price", type: "radio", required: true, label: bi("Possession is given", "قبضہ کب دیا جائے گا"), options: [
          { value: "on_full_payment", label: bi("on full payment and transfer", "مکمل ادائیگی اور منتقلی پر") },
          { value: "now", label: bi("today, on signing", "آج، دستخط کے وقت") },
        ] },
        { key: "seller_default", section: "price", type: "radio", required: true, label: bi("If the seller backs out", "اگر فروخت کنندہ پیچھے ہٹے"), options: [
          { value: "double", label: bi("seller pays back double the earnest money", "فروخت کنندہ بیعانہ کی دگنی رقم واپس کرے") },
          { value: "refund", label: bi("seller refunds the earnest money; buyer may seek specific performance", "فروخت کنندہ بیعانہ واپس کرے؛ خریدار تعمیلِ معاہدہ کا دعویٰ کر سکتا ہے") },
        ] },
        ...witnessFields, ...executionFields(),
      ],
      clauses: [
        { key: "title", kind: "title", body: { en: title.en.toUpperCase(), ur: title.ur } },
        { key: "parties", kind: "preamble", numbered: false, body: {
          en: `This agreement is made at {{city}} on {{execution_date|date}} BETWEEN ${describe("seller").en} (hereinafter called the "Seller") AND ${describe("buyer").en} (hereinafter called the "Buyer").`,
          ur: `یہ معاہدہ بمقام {{city}} بتاریخ {{execution_date|date}} ${describe("seller").ur} (جسے آئندہ "فروخت کنندہ" کہا جائے گا) اور ${describe("buyer").ur} (جسے آئندہ "خریدار" کہا جائے گا) کے درمیان طے پایا۔` } },
        { key: "whereas", kind: "recital", numbered: false, body: {
          en: "WHEREAS the Seller is the lawful owner in possession of the {{property_type}} measuring {{area}}, described as {{property_description}}, District {{district}} (hereinafter called the \"Property\"), on the basis of {{title_basis}}, and has agreed to sell the Property to the Buyer on the following terms:",
          ur: "چونکہ فروخت کنندہ {{property_type}} رقبہ {{area}}، جس کی تفصیل {{property_description}}، ضلع {{district}} ہے (جسے آئندہ \"جائیداد\" کہا جائے گا)، کا بربنائے {{title_basis}} جائز مالک و قابض ہے، اور اس نے جائیداد درج ذیل شرائط پر خریدار کو فروخت کرنا منظور کیا ہے:" } },
        { key: "price", kind: "clause", body: {
          en: `The total sale price of the Property is ${rs("total_price").en}.`, ur: `جائیداد کی کل قیمتِ فروخت ${rs("total_price").ur} ہے۔` } },
        { key: "earnest", kind: "clause", body: {
          en: `The Buyer has today paid to the Seller ${rs("earnest_money").en} as earnest money (bayana) by {{earnest_mode}}, the receipt of which the Seller acknowledges by signing this agreement.`,
          ur: `خریدار نے آج فروخت کنندہ کو ${rs("earnest_money").ur} بطور بیعانہ بذریعہ {{earnest_mode}} ادا کیے، جن کی وصولی کا فروخت کنندہ اس معاہدے پر دستخط کر کے اقرار کرتا ہے۔` } },
        { key: "balance", kind: "clause", body: {
          en: "The balance of the sale price shall be paid by the Buyer on or before {{balance_due_date|date}}, against which the Seller shall execute and get registered the sale deed / complete the transfer of the Property in favour of the Buyer or the Buyer's nominee.",
          ur: "قیمتِ فروخت کی بقایا رقم خریدار {{balance_due_date|date}} یا اس سے پہلے ادا کرے گا، جس کے عوض فروخت کنندہ خریدار یا اس کے نامزد شخص کے حق میں بیع نامہ تحریر و رجسٹر کروائے گا / جائیداد کی منتقلی مکمل کرے گا۔" } },
        { key: "poss_full", kind: "clause", includeWhen: { field: "possession", op: "eq", value: "on_full_payment" }, body: {
          en: "Vacant physical possession of the Property shall be delivered to the Buyer upon payment of the full sale price and completion of the transfer.",
          ur: "مکمل قیمتِ فروخت کی ادائیگی اور منتقلی کی تکمیل پر جائیداد کا خالی قبضہ خریدار کے حوالے کیا جائے گا۔" } },
        { key: "poss_now", kind: "clause", includeWhen: { field: "possession", op: "eq", value: "now" }, body: {
          en: "Physical possession of the Property has been delivered to the Buyer today, on signing of this agreement.",
          ur: "اس معاہدے پر دستخط کے وقت آج جائیداد کا قبضہ خریدار کے حوالے کر دیا گیا ہے۔" } },
        { key: "warranty", kind: "clause", body: {
          en: "The Seller warrants that the Property is free from all encumbrances, charges, mortgages, liens, disputes and litigation, that no other agreement for its sale has been made, and that all dues, taxes and utility bills up to the date of transfer shall be cleared by the Seller.",
          ur: "فروخت کنندہ ضمانت دیتا ہے کہ جائیداد ہر قسم کے بار، رہن، حق، تنازعہ اور مقدمہ بازی سے پاک ہے، اس کی فروخت کا کوئی اور معاہدہ نہیں کیا گیا، اور منتقلی کی تاریخ تک کے تمام واجبات، ٹیکس اور یوٹیلیٹی بل فروخت کنندہ ادا کرے گا۔" } },
        { key: "docs", kind: "clause", body: {
          en: "The Seller shall provide all title documents, NOCs and clearances needed for the transfer. Transfer fee, stamp duty and registration charges shall be borne as required by law or as the parties agree in writing.",
          ur: "فروخت کنندہ منتقلی کے لیے درکار ملکیت کی تمام دستاویزات، این او سی اور کلیئرنس فراہم کرے گا۔ منتقلی فیس، اسٹامپ ڈیوٹی اور رجسٹریشن اخراجات قانون کے مطابق یا فریقین کی تحریری رضامندی کے مطابق ادا کیے جائیں گے۔" } },
        { key: "buyer_default", kind: "clause", body: {
          en: "If the Buyer fails to pay the balance by the agreed date, the Seller may, after giving the Buyer written notice of at least fifteen days, cancel this agreement and forfeit the earnest money.",
          ur: "اگر خریدار طے شدہ تاریخ تک بقایا رقم ادا نہ کرے تو فروخت کنندہ خریدار کو کم از کم پندرہ دن کا تحریری نوٹس دینے کے بعد یہ معاہدہ منسوخ کر کے بیعانہ ضبط کر سکے گا۔" } },
        { key: "seller_double", kind: "clause", includeWhen: { field: "seller_default", op: "eq", value: "double" }, body: {
          en: "If the Seller fails or refuses to complete the sale, the Seller shall pay the Buyer double the earnest money, without prejudice to the Buyer's other remedies under law.",
          ur: "اگر فروخت کنندہ فروخت مکمل کرنے میں ناکام رہے یا انکار کرے تو وہ خریدار کو بیعانہ کی دگنی رقم ادا کرے گا، اور یہ خریدار کے دیگر قانونی حقوق کے منافی نہیں ہوگا۔" } },
        { key: "seller_refund", kind: "clause", includeWhen: { field: "seller_default", op: "eq", value: "refund" }, body: {
          en: "If the Seller fails or refuses to complete the sale, the Buyer may either require the Seller to refund the earnest money forthwith or seek specific performance of this agreement in accordance with law.",
          ur: "اگر فروخت کنندہ فروخت مکمل کرنے میں ناکام رہے یا انکار کرے تو خریدار یا تو بیعانہ کی فوری واپسی کا مطالبہ کر سکے گا یا قانون کے مطابق اس معاہدے کی تعمیل کا دعویٰ کر سکے گا۔" } },
        { key: "testimonium", kind: "recital", numbered: false, body: {
          en: "IN WITNESS WHEREOF the parties have signed this agreement at {{city}}, {{province}} on the date first written above, in the presence of the following witnesses.",
          ur: "جس کے ثبوت میں فریقین نے یہ معاہدہ بمقام {{city}}، {{province}} مذکورہ بالا تاریخ کو درج ذیل گواہان کی موجودگی میں دستخط کیا۔" } },
        { key: "signatures", kind: "signature_block", body: {
          en: "______________________\nSELLER\n{{seller_name}}\nCNIC: {{seller_cnic}}\n\n______________________\nBUYER\n{{buyer_name}}\nCNIC: {{buyer_cnic}}",
          ur: "______________________\nفروخت کنندہ\n{{seller_name}}\nشناختی کارڈ: {{seller_cnic}}\n\n______________________\nخریدار\n{{buyer_name}}\nشناختی کارڈ: {{buyer_cnic}}" } },
        witnessClause,
      ],
    },
  };
}

/* ======================= Tenancy termination notice ======================= */

const termination: LibraryTemplate = {
  docSlug: "tenancy-termination-notice", variantSlug: "standard",
  def: {
    documentName: bi("Tenancy Termination Notice", "اختتامِ کرایہ داری کا نوٹس"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Notice from landlord to tenant to end the tenancy and vacate by a date.",
    documentDescriptionUr: "مالک مکان کی جانب سے کرایہ دار کو کرایہ داری ختم کرنے اور مقررہ تاریخ تک جگہ خالی کرنے کا نوٹس۔",
    languages: ["en", "ur"], legalBasis: RENT_BASIS + " Notice periods may be fixed by the tenancy agreement or the applicable rent law.", changeNotes: SEED_TAG,
    formalities: { lawyerReview: true },
    sections: [
      { key: "landlord", title: bi("Landlord (sender)", "مالک مکان (بھیجنے والا)") }, { key: "tenant", title: bi("Tenant", "کرایہ دار") },
      { key: "details", title: bi("Notice details", "نوٹس کی تفصیل") }, executionSection,
    ],
    fields: [
      ...person("landlord", "landlord", { phone: "optional" }),
      { key: "tenant_name", section: "tenant", type: "text", required: true, label: bi("Tenant's name", "کرایہ دار کا نام") },
      { key: "premises_address", section: "tenant", type: "textarea", required: true, label: bi("Address of the rented premises", "کرایہ کی جگہ کا پتہ") },
      { key: "agreement_date", section: "details", type: "date", label: bi("Date of the rent agreement (optional)", "کرایہ نامے کی تاریخ (اختیاری)"), validation: { notFuture: true } },
      { key: "vacate_by", section: "details", type: "date", required: true, validation: { notPast: true }, label: bi("Tenant must vacate by", "کرایہ دار جگہ خالی کرے بتاریخ") },
      { key: "reason", section: "details", type: "textarea", label: bi("Reason (optional)", "وجہ (اختیاری)"), placeholder: "e.g. the premises are required for personal use" },
      amount("arrears", "details", bi("Unpaid rent/dues, if any (PKR, optional)", "واجب الادا کرایہ/واجبات اگر ہوں (روپے، اختیاری)"), false),
      ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "NOTICE OF TERMINATION OF TENANCY", ur: "نوٹس برائے اختتامِ کرایہ داری" } },
      { key: "to", kind: "preamble", numbered: false, body: {
        en: "Date: {{execution_date|date}}\n\nTo: {{tenant_name}}\n{{premises_address}}\n\nFrom: {{landlord_name}}, {{landlord_relation}} {{landlord_parent}}, CNIC No. {{landlord_cnic}}, {{landlord_address}}",
        ur: "تاریخ: {{execution_date|date}}\n\nبنام: {{tenant_name}}\n{{premises_address}}\n\nمنجانب: {{landlord_name}} {{landlord_relation}} {{landlord_parent}}، شناختی کارڈ نمبر {{landlord_cnic}}، {{landlord_address}}" } },
      { key: "intro", kind: "clause", body: {
        en: "You are a tenant of the above premises under me.", ur: "آپ مندرجہ بالا جگہ میں میرے کرایہ دار ہیں۔" } },
      { key: "agreement_ref", kind: "clause", numbered: false, includeWhen: { field: "agreement_date", op: "truthy" }, body: {
        en: "(Rent agreement dated {{agreement_date|date}}.)", ur: "(کرایہ نامہ مورخہ {{agreement_date|date}}۔)" } },
      { key: "terminate", kind: "clause", body: {
        en: "By this notice I terminate your tenancy and require you to vacate the premises and hand over vacant and peaceful possession to me on or before {{vacate_by|date}}.",
        ur: "اس نوٹس کے ذریعے میں آپ کی کرایہ داری ختم کرتا/کرتی ہوں اور مطالبہ کرتا/کرتی ہوں کہ آپ {{vacate_by|date}} یا اس سے پہلے جگہ خالی کر کے اس کا خالی اور پُرامن قبضہ میرے حوالے کریں۔" } },
      { key: "reason", kind: "clause", includeWhen: { field: "reason", op: "truthy" }, body: { en: "Reason: {{reason}}", ur: "وجہ: {{reason}}" } },
      { key: "arrears", kind: "clause", includeWhen: { field: "arrears", op: "truthy" }, body: {
        en: `You are also required to clear outstanding rent and dues of ${rs("arrears").en} and all utility bills up to the date of vacating.`,
        ur: `آپ پر لازم ہے کہ ${rs("arrears").ur} کا بقایا کرایہ و واجبات اور جگہ خالی کرنے کی تاریخ تک کے تمام یوٹیلیٹی بل بھی ادا کریں۔` } },
      { key: "deposit", kind: "clause", body: {
        en: "Your security deposit will be settled in accordance with the tenancy agreement after you hand over possession.",
        ur: "قبضہ حوالے کرنے کے بعد آپ کے زرِ ضمانت کا تصفیہ کرایہ نامے کے مطابق کیا جائے گا۔" } },
      { key: "consequence", kind: "clause", body: {
        en: "If you fail to vacate by the above date, I shall be constrained to take legal proceedings for eviction and recovery of dues, at your risk as to costs.",
        ur: "اگر آپ مذکورہ تاریخ تک جگہ خالی نہ کریں تو میں بے دخلی اور واجبات کی وصولی کے لیے قانونی کارروائی پر مجبور ہوں گا/گی، جس کے اخراجات کی ذمہ داری آپ پر ہوگی۔" } },
      { key: "sign", kind: "signature_block", body: {
        en: "______________________\n{{landlord_name}}\nLandlord", ur: "______________________\n{{landlord_name}}\nمالک مکان" } },
    ],
  },
};

export const PROPERTY: LibraryTemplate[] = [
  rentAgreement("residential", "residential-rent-agreement"),
  rentAgreement("commercial", "commercial-rent-agreement"),
  rentAgreement("shop", "shop-rent-agreement"),
  saleAgreement("agreement-to-sell", { en: "Agreement to Sell", ur: "اقرار نامہ بیع" }),
  saleAgreement("bayana-agreement", { en: "Bayana Agreement", ur: "بیعانہ نامہ" }),
  termination,
];
