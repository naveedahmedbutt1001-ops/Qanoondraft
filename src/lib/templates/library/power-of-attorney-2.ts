import type { ClauseDef, FieldDef } from "@/lib/engine";
import { bi, PROPERTY_TYPES, type LibraryTemplate } from "./common";
import { appoint, check, closing, common, exec, parties, POA_BASIS, sections } from "./power-of-attorney";

const propertyFields = (section = "powers"): FieldDef[] => [
  { key: "property_type", section, type: "select", required: true, label: bi("Type of property", "جائیداد کی قسم"), options: PROPERTY_TYPES },
  { key: "property_description", section, type: "textarea", required: true, validation: { minLength: 10, maxLength: 800 },
    label: bi("Full description (address, plot/house no., khasra/khewat no., area)", "مکمل تفصیل (پتہ، پلاٹ/مکان نمبر، خسرہ/کھیوٹ نمبر، رقبہ)") },
  { key: "district", section, type: "text", required: true, label: bi("District", "ضلع") },
];
const propertyRecital: ClauseDef = { key: "property", kind: "recital", numbered: false, body: {
  en: "in respect of the {{property_type}} described as {{property_description}}, District {{district}} (hereinafter called the \"Property\"):",
  ur: "{{property_type}} جس کی تفصیل {{property_description}}، ضلع {{district}} ہے (جسے آئندہ \"جائیداد\" کہا جائے گا) کے سلسلے میں:",
} };
const p = (key: string, en: string, ur: string, includeWhen?: ClauseDef["includeWhen"]): ClauseDef => ({ key, kind: "clause", includeWhen, body: { en, ur } });

/* ======================= Irrevocable ======================= */
const irrevocable: LibraryTemplate = {
  docSlug: "irrevocable-power-of-attorney", variantSlug: "standard",
  def: {
    ...common,
    legalBasis: POA_BASIS + " Irrevocability: Contract Act, 1872, s. 202 — an agency cannot be terminated to the prejudice of an interest the agent has in the subject matter. Typically used where the attorney has paid consideration (e.g. a buyer). Reviewing lawyer: confirm that a genuine interest exists; otherwise the power remains revocable.",
    documentName: bi("Irrevocable Power of Attorney", "ناقابلِ تنسیخ مختار نامہ"), variantName: bi("Coupled with interest", "مفاد سے وابستہ"),
    documentDescriptionEn: "A power of attorney that cannot be cancelled because the attorney has paid for, or has an interest in, the property — commonly given to a buyer.",
    documentDescriptionUr: "ایسا مختار نامہ جو منسوخ نہیں ہو سکتا کیونکہ مختار نے جائیداد کی قیمت ادا کی ہے یا اس میں مفاد رکھتا ہے — عموماً خریدار کو دیا جاتا ہے۔",
    formalities: { stampPaper: true, attestation: true, registration: true, witnesses: 2, lawyerReview: true },
    sections: sections(bi("Property and consideration", "جائیداد اور معاوضہ")),
    fields: [
      ...parties, ...propertyFields(),
      { key: "consideration", section: "powers", type: "currency", required: true, validation: { min: 1 }, label: bi("Consideration received from the attorney (PKR)", "مختار سے وصول شدہ معاوضہ (روپے)") },
      { key: "interest_basis", section: "powers", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Why the attorney has an interest", "مختار کا مفاد کس بنا پر ہے"),
        placeholder: "e.g. the attorney has purchased the Property under an agreement to sell dated 1 November 2026 and paid the full price" },
      ...exec,
    ],
    clauses: [
      ...appoint("IRREVOCABLE POWER OF ATTORNEY", "ناقابلِ تنسیخ مختار نامہ"),
      propertyRecital,
      p("interest", "WHEREAS the Attorney has an interest in the Property, namely {{interest_basis}}, and has paid me Rs. {{consideration|amount}}/- ({{consideration|words}}), the receipt of which I acknowledge.",
        "چونکہ مختار جائیداد میں مفاد رکھتا ہے، یعنی {{interest_basis}}، اور اس نے مجھے مبلغ {{consideration|amount}}/- روپے ادا کیے ہیں جن کی وصولی کا میں اقرار کرتا/کرتی ہوں۔"),
      p("powers", "The Attorney may sell, transfer, gift, mortgage or otherwise deal with the Property in any manner, including in the Attorney's own favour or in favour of the Attorney's nominee; receive any consideration; execute and present for registration sale deeds, transfer deeds and other instruments; and appear before the Sub-Registrar, revenue officers, development authorities and housing societies for mutation and transfer of the Property.",
        "مختار جائیداد کو کسی بھی طرح فروخت، منتقل، ہبہ، رہن یا اس سے متعلق کوئی بھی معاملہ کر سکتا ہے، بشمول اپنے یا اپنے نامزد شخص کے حق میں؛ کوئی بھی معاوضہ وصول کر سکتا ہے؛ بیع نامہ، انتقال نامہ اور دیگر دستاویزات تحریر کر کے رجسٹریشن کے لیے پیش کر سکتا ہے؛ اور انتقال و منتقلی کے لیے سب رجسٹرار، ریونیو افسران، ترقیاتی اداروں اور ہاؤسنگ سوسائٹیوں کے سامنے پیش ہو سکتا ہے۔"),
      p("irrevocable", "As this power of attorney is given for consideration and is coupled with an interest of the Attorney in the Property, it is IRREVOCABLE and shall not be revoked by me, nor terminated by my death, insanity or insolvency, to the prejudice of that interest.",
        "چونکہ یہ مختار نامہ معاوضے کے عوض دیا گیا ہے اور جائیداد میں مختار کے مفاد سے وابستہ ہے، اس لیے یہ ناقابلِ تنسیخ ہے اور اس مفاد کے نقصان کی صورت میں نہ میں اسے منسوخ کروں گا/گی اور نہ ہی یہ میری وفات، فاترالعقلی یا دیوالیہ پن سے ختم ہوگا۔"),
      p("no_dealing", "I undertake not to sell, transfer, mortgage or otherwise deal with the Property myself.", "میں اقرار کرتا/کرتی ہوں کہ میں خود جائیداد کو فروخت، منتقل، رہن یا اس سے متعلق کوئی معاملہ نہیں کروں گا/گی۔"),
      ...closing({ revocable: false }),
    ],
  },
};

/* ======================= Sale and purchase ======================= */
const salePurchase: LibraryTemplate = {
  docSlug: "power-of-attorney-sale-purchase", variantSlug: "standard",
  def: {
    ...common,
    documentName: bi("Power of Attorney for Sale and Purchase", "خرید و فروخت کے لیے مختار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise someone to sell your property, or to buy a property for you, within limits you set.",
    documentDescriptionUr: "کسی کو آپ کی مقرر کردہ حدود میں آپ کی جائیداد فروخت کرنے یا آپ کے لیے جائیداد خریدنے کا اختیار دیں۔",
    formalities: { stampPaper: true, attestation: true, registration: true, witnesses: 2, lawyerReview: true },
    sections: sections(bi("The transaction", "لین دین")),
    fields: [
      ...parties,
      { key: "mode", section: "powers", type: "radio", required: true, label: bi("The attorney will", "مختار"), options: [
        { value: "sell", label: bi("sell my property", "میری جائیداد فروخت کرے گا") }, { value: "purchase", label: bi("purchase a property for me", "میرے لیے جائیداد خریدے گا") },
      ] },
      ...propertyFields(),
      { key: "price_limit", section: "powers", type: "currency", required: true, validation: { min: 1 }, label: bi("Price limit (PKR) — minimum if selling, maximum if buying", "قیمت کی حد (روپے) — فروخت میں کم از کم، خرید میں زیادہ سے زیادہ") },
      check("receive_money", "Attorney may receive the sale price", "مختار زرِ بیع وصول کر سکتا ہے", ["If unticked, the buyer must pay you directly.", "اگر منتخب نہ کیا تو خریدار براہِ راست آپ کو ادائیگی کرے گا۔"]),
      ...exec,
    ],
    clauses: [
      ...appoint("POWER OF ATTORNEY (SALE / PURCHASE OF PROPERTY)", "مختار نامہ (خرید و فروخت جائیداد)"),
      propertyRecital,
      p("sell", "To negotiate and agree the sale of the Property for not less than Rs. {{price_limit|amount}}/- ({{price_limit|words}}); to sign agreements to sell, receipts and the sale deed or transfer documents; to present them for registration and admit execution before the Sub-Registrar; and to appear before revenue officers and housing authorities for mutation or transfer in favour of the purchaser.",
        "جائیداد کی فروخت کے لیے بات چیت اور معاہدہ کرنا، بشرطیکہ قیمت مبلغ {{price_limit|amount}}/- روپے سے کم نہ ہو؛ اقرار نامہ بیع، رسیدیں اور بیع نامہ یا منتقلی کی دستاویزات پر دستخط کرنا؛ انہیں رجسٹریشن کے لیے پیش کرنا اور سب رجسٹرار کے سامنے تکمیل کا اقرار کرنا؛ اور خریدار کے حق میں انتقال یا منتقلی کے لیے ریونیو افسران اور ہاؤسنگ اتھارٹیز کے سامنے پیش ہونا۔",
        { field: "mode", op: "eq", value: "sell" }),
      p("receive", "To receive the sale price from the purchaser and to give a valid receipt and discharge for it, and to account to me for it in full.",
        "خریدار سے زرِ بیع وصول کرنا اور اس کی جائز رسید و بیباقی دینا، اور اس کا مکمل حساب مجھے دینا۔", { all: [{ field: "mode", op: "eq", value: "sell" }, { field: "receive_money", op: "truthy" }] }),
      p("no_receive", "The sale price shall be paid by the purchaser directly into my bank account, and the Attorney shall not receive it.",
        "زرِ بیع خریدار براہِ راست میرے بینک اکاؤنٹ میں ادا کرے گا، اور مختار اسے وصول نہیں کرے گا۔", { all: [{ field: "mode", op: "eq", value: "sell" }, { field: "receive_money", op: "falsy" }] }),
      p("purchase", "To negotiate and agree the purchase of the Property in my name for not more than Rs. {{price_limit|amount}}/- ({{price_limit|words}}); to verify its title and records; to pay the price from funds provided by me; to sign the agreement and accept the sale deed or transfer in my name; and to appear before the Sub-Registrar and other authorities for its registration and mutation in my name.",
        "میرے نام پر جائیداد کی خرید کے لیے بات چیت اور معاہدہ کرنا، بشرطیکہ قیمت مبلغ {{price_limit|amount}}/- روپے سے زیادہ نہ ہو؛ اس کی ملکیت اور ریکارڈ کی تصدیق کرنا؛ میری فراہم کردہ رقم سے قیمت ادا کرنا؛ معاہدے پر دستخط کرنا اور میرے نام پر بیع نامہ یا منتقلی قبول کرنا؛ اور میرے نام پر رجسٹریشن و انتقال کے لیے سب رجسٹرار اور دیگر حکام کے سامنے پیش ہونا۔",
        { field: "mode", op: "eq", value: "purchase" }),
      ...closing(),
    ],
  },
};

/* ======================= Court representation ======================= */
const court: LibraryTemplate = {
  docSlug: "power-of-attorney-court", variantSlug: "standard",
  def: {
    ...common,
    legalBasis: POA_BASIS + " Code of Civil Procedure, 1908, Order III Rules 1–2 (appearance through recognised agents holding a power of attorney). An advocate is engaged separately by vakalatnama; a recognised agent may not plead as an advocate. Reviewing lawyer: confirm the court's practice on recognised agents.",
    documentName: bi("Power of Attorney for Court Representation", "عدالتی نمائندگی کے لیے مختار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise a family member or agent to pursue or defend a court case for you — engage lawyers, sign papers, attend hearings.",
    documentDescriptionUr: "خاندان کے فرد یا نمائندے کو اپنی جانب سے مقدمہ چلانے یا دفاع کا اختیار دیں — وکیل مقرر کرنا، کاغذات پر دستخط، سماعت میں حاضری۔",
    formalities: { stampPaper: true, attestation: true, witnesses: 2, courtFiling: true, lawyerReview: true },
    sections: sections(bi("The case", "مقدمہ")),
    fields: [
      ...parties,
      { key: "scope", section: "powers", type: "radio", required: true, label: bi("Which cases?", "کون سے مقدمات؟"), options: [
        { value: "specific", label: bi("A specific case", "ایک مخصوص مقدمہ") }, { value: "all", label: bi("All my cases", "میرے تمام مقدمات") },
      ] },
      { key: "case_title", section: "powers", type: "text", label: bi("Case title", "مقدمے کا عنوان"), placeholder: "e.g. Ahmed Raza vs. Kamran Iqbal",
        showWhen: { field: "scope", op: "eq", value: "specific" }, requiredWhen: { field: "scope", op: "eq", value: "specific" } },
      { key: "case_court", section: "powers", type: "text", label: bi("Court and case number", "عدالت اور مقدمہ نمبر"), placeholder: "e.g. Civil Judge 1st Class, Lahore — Suit No. 123/2026",
        showWhen: { field: "scope", op: "eq", value: "specific" }, requiredWhen: { field: "scope", op: "eq", value: "specific" } },
      check("compromise", "May compromise, settle or withdraw", "مصالحت، تصفیہ یا مقدمہ واپس لے سکتا ہے"),
      check("receive_money", "May receive money / decretal amounts", "رقم / ڈگری کی رقم وصول کر سکتا ہے"),
      ...exec,
    ],
    clauses: [
      ...appoint("POWER OF ATTORNEY (COURT PROCEEDINGS)", "مختار نامہ (عدالتی کارروائی)"),
      p("specific", "in respect of the case titled {{case_title}}, pending before / to be filed in {{case_court}}, and all connected proceedings, appeals, revisions and execution:",
        "مقدمہ بعنوان {{case_title}}، جو {{case_court}} میں زیرِ سماعت ہے / دائر کیا جانا ہے، اور اس سے متعلق تمام کارروائیوں، اپیلوں، نگرانیوں اور اجراء کے سلسلے میں:", { field: "scope", op: "eq", value: "specific" }),
      p("all", "in respect of all suits, appeals, applications, complaints and other proceedings filed or to be filed by or against me in any court, tribunal or authority in Pakistan:",
        "پاکستان کی کسی بھی عدالت، ٹربیونل یا اتھارٹی میں میری جانب سے یا میرے خلاف دائر شدہ یا دائر کیے جانے والے تمام دعووں، اپیلوں، درخواستوں، استغاثوں اور دیگر کارروائیوں کے سلسلے میں:", { field: "scope", op: "eq", value: "all" }),
      p("engage", "To engage, instruct and remove advocates, and to sign vakalatnamas in their favour on my behalf.", "وکلاء مقرر کرنا، انہیں ہدایات دینا اور تبدیل کرنا، اور میری جانب سے ان کے حق میں وکالت نامے پر دستخط کرنا۔"),
      p("sign", "To sign, verify and file plaints, written statements, appeals, applications, affidavits and other documents, and to obtain certified copies.", "دعوے، جوابِ دعویٰ، اپیلیں، درخواستیں، بیاناتِ حلفی اور دیگر دستاویزات پر دستخط، تصدیق اور دائر کرنا، اور مصدقہ نقول حاصل کرنا۔"),
      p("appear", "To appear before the court as my recognised agent, attend hearings, produce and receive documents, and pay court fees and costs.", "میرے تسلیم شدہ نمائندے کے طور پر عدالت میں پیش ہونا، سماعتوں میں حاضر ہونا، دستاویزات پیش اور وصول کرنا، اور کورٹ فیس و اخراجات ادا کرنا۔"),
      p("compromise", "To compromise, settle, refer to arbitration or withdraw any such proceedings.", "ایسی کسی بھی کارروائی میں مصالحت، تصفیہ، ثالثی کے سپرد یا واپس لینا۔", { field: "compromise", op: "truthy" }),
      p("no_compromise", "The Attorney shall not compromise, settle or withdraw any proceedings without my prior written consent.", "مختار میری پیشگی تحریری اجازت کے بغیر کسی کارروائی میں مصالحت، تصفیہ یا واپسی نہیں کرے گا۔", { field: "compromise", op: "falsy" }),
      p("money", "To receive any money, decretal amount or costs payable to me and give valid receipts for them.", "میری واجب الادا کوئی بھی رقم، ڈگری کی رقم یا اخراجات وصول کر کے ان کی جائز رسید دینا۔", { field: "receive_money", op: "truthy" }),
      ...closing(),
    ],
  },
};

/* ======================= Overseas Pakistani ======================= */
const overseas: LibraryTemplate = {
  docSlug: "power-of-attorney-overseas", variantSlug: "standard",
  def: {
    ...common,
    legalBasis: POA_BASIS + " Executed abroad: attestation by a Pakistan Embassy/Consulate (or as required by the receiving authority), and on arrival in Pakistan, compliance with stamp duty and, where required, adjudication/registration. Reviewing lawyer: confirm current attestation route (e.g. consular attestation, MOFA) and authority-specific requirements.",
    documentName: bi("Power of Attorney for Overseas Pakistani", "سمندر پار پاکستانی کے لیے مختار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "For Pakistanis living abroad: appoint someone in Pakistan to handle your property, offices and other affairs. Usually attested at a Pakistan embassy or consulate.",
    documentDescriptionUr: "بیرونِ ملک مقیم پاکستانیوں کے لیے: پاکستان میں کسی کو اپنی جائیداد، دفاتر اور دیگر معاملات کا اختیار دیں۔ عموماً پاکستانی سفارت خانے یا قونصل خانے سے تصدیق ہوتی ہے۔",
    formalities: { attestation: true, notarization: true, stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: sections(bi("Abroad details and powers", "بیرونِ ملک تفصیلات اور اختیارات")),
    fields: [
      ...parties,
      { key: "country", section: "powers", type: "text", required: true, label: bi("Country where you live", "ملک جہاں آپ مقیم ہیں") },
      { key: "foreign_address", section: "powers", type: "textarea", required: true, label: bi("Your address abroad", "بیرونِ ملک آپ کا پتہ") },
      { key: "passport_no", section: "powers", type: "text", required: true, sensitive: true, label: bi("Passport / NICOP number", "پاسپورٹ / نائیکوپ نمبر") },
      check("manage_property", "Manage, rent out and maintain my properties in Pakistan", "پاکستان میں میری جائیدادوں کا انتظام، کرایہ داری اور دیکھ بھال"),
      check("records", "Obtain records, fard, NOCs and documents", "ریکارڈ، فرد، این او سی اور دستاویزات حاصل کرنا"),
      check("offices", "Represent me before government offices, NADRA, banks and utilities", "سرکاری دفاتر، نادرا، بینکوں اور یوٹیلیٹی اداروں میں نمائندگی"),
      check("sale_power", "Sell or transfer my immovable property", "میری غیر منقولہ جائیداد کی فروخت یا منتقلی"),
      { key: "property_details", section: "powers", type: "textarea", label: bi("Property covered (if the power relates to property)", "متعلقہ جائیداد (اگر اختیار جائیداد سے متعلق ہو)"),
        requiredWhen: { field: "sale_power", op: "truthy" } },
      { key: "additional_powers", section: "powers", type: "textarea", label: bi("Other powers (optional)", "دیگر اختیارات (اختیاری)") },
      ...exec,
    ],
    clauses: [
      ...appoint("POWER OF ATTORNEY (OVERSEAS PAKISTANI)", "مختار نامہ (سمندر پار پاکستانی)"),
      p("abroad", "I am presently residing at {{foreign_address}}, {{country}}, holding Passport/NICOP No. {{passport_no}}, and being unable to attend to my affairs in Pakistan personally, I appoint the Attorney for the following purposes:",
        "میں اس وقت {{foreign_address}}، {{country}} میں مقیم ہوں، حامل پاسپورٹ/نائیکوپ نمبر {{passport_no}}، اور پاکستان میں اپنے معاملات ذاتی طور پر نمٹانے سے قاصر ہونے کی وجہ سے مختار کو درج ذیل مقاصد کے لیے مقرر کرتا/کرتی ہوں:"),
      p("prop", "To be applied to the following property: {{property_details}}.", "درج ذیل جائیداد کے سلسلے میں: {{property_details}}۔", { field: "property_details", op: "truthy" }),
      p("manage", "To manage, maintain and let out my properties in Pakistan, collect rents and give receipts, and pay taxes, dues and bills.", "پاکستان میں میری جائیدادوں کا انتظام، دیکھ بھال اور کرایہ داری کرنا، کرایہ وصول کر کے رسید دینا، اور ٹیکس، واجبات اور بل ادا کرنا۔", { field: "manage_property", op: "truthy" }),
      p("records", "To apply for and obtain records, fard, mutation copies, site plans, NOCs and other documents from any office.", "کسی بھی دفتر سے ریکارڈ، فرد، انتقالات کی نقول، نقشے، این او سی اور دیگر دستاویزات کے لیے درخواست دینا اور حاصل کرنا۔", { field: "records", op: "truthy" }),
      p("offices", "To represent me before government departments, NADRA, banks, utility companies and other institutions, and sign and submit applications and forms.", "سرکاری محکموں، نادرا، بینکوں، یوٹیلیٹی کمپنیوں اور دیگر اداروں کے سامنے میری نمائندگی کرنا، اور درخواستوں و فارموں پر دستخط کر کے جمع کرانا۔", { field: "offices", op: "truthy" }),
      p("sell", "To sell or transfer the said property, receive the consideration, execute and get registered the sale or transfer deed, and appear before the Sub-Registrar and revenue and housing authorities for that purpose.", "مذکورہ جائیداد فروخت یا منتقل کرنا، معاوضہ وصول کرنا، بیع یا انتقال نامہ تحریر اور رجسٹر کروانا، اور اس غرض سے سب رجسٹرار اور ریونیو و ہاؤسنگ حکام کے سامنے پیش ہونا۔", { field: "sale_power", op: "truthy" }),
      p("no_sell", "The Attorney shall NOT sell, gift, mortgage or otherwise transfer any of my immovable property.", "مختار میری کسی غیر منقولہ جائیداد کو فروخت، ہبہ، رہن یا کسی اور طرح منتقل نہیں کرے گا۔", { field: "sale_power", op: "falsy" }),
      p("other", "In addition: {{additional_powers}}", "اس کے علاوہ: {{additional_powers}}", { field: "additional_powers", op: "truthy" }),
      ...closing(),
      { key: "attestation", kind: "note", body: {
        en: "ATTESTATION\nSigned before me on ______________ at ______________.\n\n______________________\nConsular Officer / Notary Public (seal)",
        ur: "تصدیق\nمیرے روبرو بتاریخ ______________ بمقام ______________ دستخط کیے گئے۔\n\n______________________\nقونصلر افسر / نوٹری پبلک (مہر)" } },
    ],
  },
};

export const POWER_OF_ATTORNEY_2: LibraryTemplate[] = [irrevocable, salePurchase, court, overseas];
