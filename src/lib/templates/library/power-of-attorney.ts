import type { ClauseDef, FieldDef, SectionDef } from "@/lib/engine";
import {
  bi, describe, executionFields, executionSection, PROPERTY_TYPES, person, SEED_TAG, witnessClause, witnessFields, witnessSection,
  type LibraryTemplate,
} from "./common";

export const POA_BASIS =
  "Powers of Attorney Act, 1882; Contract Act, 1872 (agency: ss. 182 onwards, revocation and termination of agency: ss. 201–210); Stamp Act, 1899 as amended provincially (power-of-attorney article — confirm current duty); Registration Act, 1908 — confirm whether registration/attestation is needed, particularly where the power covers sale or transfer of immovable property. Reviewing lawyer: verify provincial requirements and any authority-specific formats (banks, NADRA, land record offices).";

export const sections = (powersTitle = bi("Powers", "اختیارات")): SectionDef[] => [
  { key: "principal", title: bi("You (the principal)", "آپ (موکل)") },
  { key: "attorney", title: bi("Your attorney", "آپ کا مختار") },
  { key: "powers", title: powersTitle },
  witnessSection(),
  executionSection,
];

export const parties: FieldDef[] = [
  ...person("principal", "principal", { phone: "optional" }),
  ...person("attorney", "attorney"),
  { key: "relationship", section: "attorney", type: "text", label: bi("Relationship with you (optional)", "آپ سے رشتہ (اختیاری)"), placeholder: "e.g. brother, friend" },
];

export const appoint = (title: string, titleUr: string): ClauseDef[] => [
  { key: "title", kind: "title", body: { en: title, ur: titleUr } },
  { key: "preamble", kind: "preamble", numbered: false, body: {
    en: `KNOW ALL MEN BY THESE PRESENTS that I, ${describe("principal").en} (hereinafter called the "Principal"), do hereby appoint, nominate and constitute ${describe("attorney").en} (hereinafter called the "Attorney"), as my true and lawful attorney, to do the following acts, deeds and things in my name and on my behalf:`,
    ur: `بذریعہ ہذا سب پر واضح ہو کہ میں، ${describe("principal").ur} (جسے آئندہ "موکل" کہا جائے گا)، ${describe("attorney").ur} (جسے آئندہ "مختار" کہا جائے گا) کو اپنا جائز اور حقیقی مختار مقرر کرتا/کرتی ہوں تاکہ وہ میرے نام سے اور میری جانب سے درج ذیل امور انجام دے:`,
  } },
  { key: "relation", kind: "recital", numbered: false, includeWhen: { field: "relationship", op: "truthy" }, body: {
    en: "(The Attorney is my {{relationship}}.)", ur: "(مختار میرے/میری {{relationship}} ہیں۔)",
  } },
];

export const closing = (opts: { revocable?: boolean } = { revocable: true }): ClauseDef[] => [
  { key: "ratify", kind: "clause", body: {
    en: "AND I hereby agree to ratify and confirm all acts, deeds and things lawfully done by the Attorney within the scope of the authority conferred by this instrument, as if they had been done by me personally.",
    ur: "اور میں اقرار کرتا/کرتی ہوں کہ اس دستاویز کے ذریعے دیے گئے اختیار کے دائرے میں مختار کی جانب سے جائز طور پر کیے گئے تمام افعال کو میں اس طرح تسلیم اور منظور کروں گا/گی گویا وہ میں نے خود کیے ہوں۔",
  } },
  ...(opts.revocable ? [{ key: "revocation", kind: "clause" as const, body: {
    en: "This power of attorney may be revoked by me at any time by written notice to the Attorney, and shall otherwise remain in force until so revoked or until it terminates by operation of law.",
    ur: "میں کسی بھی وقت مختار کو تحریری اطلاع دے کر یہ مختار نامہ منسوخ کر سکتا/سکتی ہوں، بصورتِ دیگر یہ منسوخی تک یا قانون کے مطابق ختم ہونے تک نافذ رہے گا۔",
  } }] : []),
  { key: "testimonium", kind: "recital", numbered: false, body: {
    en: "IN WITNESS WHEREOF I have signed this power of attorney at {{city}}, {{province}} on {{execution_date|date}} in the presence of the witnesses named below.",
    ur: "جس کے ثبوت میں میں نے یہ مختار نامہ بمقام {{city}}، {{province}} بتاریخ {{execution_date|date}} درج ذیل گواہان کی موجودگی میں دستخط کیا۔",
  } },
  { key: "signatures", kind: "signature_block", body: {
    en: "______________________\nPRINCIPAL\n{{principal_name}}\nCNIC: {{principal_cnic}}\n\n______________________\nACCEPTED BY THE ATTORNEY\n{{attorney_name}}\nCNIC: {{attorney_cnic}}",
    ur: "______________________\nموکل\n{{principal_name}}\nشناختی کارڈ: {{principal_cnic}}\n\n______________________\nقبول کنندہ مختار\n{{attorney_name}}\nشناختی کارڈ: {{attorney_cnic}}",
  } },
  witnessClause,
];

export const exec = [...witnessFields, ...executionFields()];
export const common = {
  languages: ["en", "ur"] as ("en" | "ur")[],
  legalBasis: POA_BASIS,
  changeNotes: SEED_TAG,
};
export const check = (key: string, en: string, ur: string, help?: [string, string]): FieldDef =>
  ({ key, section: "powers", type: "checkbox", label: bi(en, ur), help: help ? bi(help[0], help[1]) : undefined });
const power = (key: string, en: string, ur: string): ClauseDef => ({ key: `p_${key}`, kind: "clause", includeWhen: { field: key, op: "truthy" }, body: { en, ur } });

/* ======================= General Power of Attorney ======================= */

const general: LibraryTemplate = {
  docSlug: "general-power-of-attorney", variantSlug: "standard",
  def: {
    ...common,
    documentName: bi("General Power of Attorney", "عام مختار نامہ"),
    variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise someone you trust to manage your affairs generally while you are away or unavailable.",
    documentDescriptionUr: "اپنی غیر موجودگی میں کسی قابلِ اعتماد شخص کو اپنے عمومی معاملات چلانے کا اختیار دیں۔",
    formalities: { stampPaper: true, attestation: true, witnesses: 2, lawyerReview: true },
    sections: sections(bi("Powers you are giving", "دیے جانے والے اختیارات")),
    fields: [
      ...parties,
      check("manage_property", "Manage my properties and collect rents", "میری جائیدادوں کا انتظام اور کرایہ کی وصولی"),
      check("appear_offices", "Represent me before government and other offices", "سرکاری و دیگر دفاتر میں میری نمائندگی"),
      check("utilities", "Deal with utility connections and bills", "یوٹیلیٹی کنکشن اور بلوں کے معاملات"),
      check("taxes", "Deal with my tax matters", "میرے ٹیکس کے معاملات"),
      check("legal_proceedings", "Engage lawyers and conduct legal proceedings for me", "وکیل مقرر کرنا اور میری جانب سے قانونی کارروائی"),
      check("banking", "Operate my bank accounts", "میرے بینک اکاؤنٹس چلانا",
        ["Many banks insist on their own form; check with your branch.", "اکثر بینک اپنا فارم لازمی قرار دیتے ہیں؛ اپنی برانچ سے معلوم کریں۔"]),
      check("sale_power", "Sell, transfer or mortgage my immovable property", "میری غیر منقولہ جائیداد کی فروخت، منتقلی یا رہن",
        ["Only tick if you really intend this. A power to sell usually needs registration/attestation.", "صرف اسی صورت میں منتخب کریں جب واقعی ارادہ ہو۔ فروخت کے اختیار کے لیے عموماً رجسٹریشن/تصدیق درکار ہوتی ہے۔"]),
      { key: "additional_powers", section: "powers", type: "textarea", label: bi("Any other specific powers (optional)", "کوئی دیگر مخصوص اختیارات (اختیاری)") },
      { key: "excluded_matters", section: "powers", type: "textarea", label: bi("Anything the attorney must NOT do (optional)", "وہ امور جو مختار نہیں کر سکتا (اختیاری)") },
      ...exec,
    ],
    clauses: [
      ...appoint("GENERAL POWER OF ATTORNEY", "عام مختار نامہ"),
      { key: "general", kind: "clause", body: {
        en: "To manage, supervise and look after my affairs generally, and to sign, execute and deliver such applications, letters, receipts and other documents as may be necessary for that purpose.",
        ur: "میرے معاملات کی عمومی نگرانی اور دیکھ بھال کرنا، اور اس مقصد کے لیے درکار درخواستوں، خطوط، رسیدوں اور دیگر دستاویزات پر دستخط کرنا اور انہیں جمع کرانا۔",
      } },
      power("manage_property", "To manage, maintain and look after my movable and immovable properties, to let them out on such terms as the Attorney thinks fit, and to collect and give receipts for rents and other income arising from them.",
        "میری منقولہ و غیر منقولہ جائیدادوں کا انتظام اور دیکھ بھال کرنا، انہیں مناسب شرائط پر کرایہ پر دینا، اور ان سے حاصل ہونے والے کرایہ و دیگر آمدنی وصول کر کے رسید دینا۔"),
      power("appear_offices", "To appear and represent me before any federal, provincial or local government office, department, authority, company or institution, and to submit, sign and receive applications, forms and documents on my behalf.",
        "کسی بھی وفاقی، صوبائی یا مقامی سرکاری دفتر، محکمہ، اتھارٹی، کمپنی یا ادارے کے سامنے میری نمائندگی کرنا، اور میری جانب سے درخواستیں اور فارم جمع کرانا، ان پر دستخط کرنا اور دستاویزات وصول کرنا۔"),
      power("utilities", "To apply for, maintain, transfer or disconnect electricity, gas, water, telephone and internet connections, and to pay the related bills and charges.",
        "بجلی، گیس، پانی، ٹیلیفون اور انٹرنیٹ کنکشن کے لیے درخواست دینا، انہیں برقرار رکھنا، منتقل یا منقطع کروانا، اور متعلقہ بل و واجبات ادا کرنا۔"),
      power("taxes", "To deal with my income tax, property tax and other tax matters, to file returns and statements, and to correspond with and appear before the tax authorities.",
        "میرے انکم ٹیکس، پراپرٹی ٹیکس اور دیگر ٹیکس معاملات نمٹانا، گوشوارے جمع کرانا، اور ٹیکس حکام سے خط و کتابت کرنا اور ان کے سامنے پیش ہونا۔"),
      power("legal_proceedings", "To engage and instruct advocates, and to institute, defend, prosecute, compromise or withdraw suits, appeals, applications and other legal proceedings on my behalf, and to sign and verify pleadings and affidavits in connection with them.",
        "وکلاء مقرر کرنا اور انہیں ہدایات دینا، اور میری جانب سے مقدمات، اپیلیں، درخواستیں اور دیگر قانونی کارروائیاں دائر کرنا، ان کا دفاع کرنا، پیروی کرنا، مصالحت کرنا یا واپس لینا، اور ان سے متعلق عرضیوں اور بیاناتِ حلفی پر دستخط و تصدیق کرنا۔"),
      power("banking", "To operate my bank account(s), to deposit and withdraw money, to sign cheques and banking instruments, and to obtain statements, subject to the requirements of the bank concerned.",
        "متعلقہ بینک کی شرائط کے تابع، میرے بینک اکاؤنٹ چلانا، رقم جمع کرانا اور نکلوانا، چیک اور بینکاری دستاویزات پر دستخط کرنا اور اسٹیٹمنٹ حاصل کرنا۔"),
      power("sale_power", "To sell, transfer, exchange or mortgage any of my immovable properties for such consideration and on such terms as the Attorney thinks fit, to receive the consideration and give a valid discharge for it, to execute and present for registration any sale deed, transfer or mortgage deed, and to appear before the Sub-Registrar, revenue officers and housing authorities for that purpose.",
        "میری کسی بھی غیر منقولہ جائیداد کو ایسے معاوضے اور شرائط پر جو مختار مناسب سمجھے فروخت، منتقل، تبادلہ یا رہن کرنا، معاوضہ وصول کر کے اس کی رسید دینا، بیع نامہ، انتقال یا رہن نامہ تحریر کر کے رجسٹریشن کے لیے پیش کرنا، اور اس غرض سے سب رجسٹرار، ریونیو افسران اور ہاؤسنگ اتھارٹیز کے سامنے پیش ہونا۔"),
      { key: "no_sale", kind: "clause", includeWhen: { field: "sale_power", op: "falsy" }, body: {
        en: "Notwithstanding anything contained in this instrument, the Attorney shall NOT sell, gift, mortgage, exchange or otherwise transfer any of my immovable property.",
        ur: "اس دستاویز میں درج کسی بھی بات کے باوجود، مختار میری کسی غیر منقولہ جائیداد کو فروخت، ہبہ، رہن، تبادلہ یا کسی اور طرح منتقل نہیں کرے گا۔",
      } },
      { key: "additional", kind: "clause", includeWhen: { field: "additional_powers", op: "truthy" }, body: {
        en: "In addition, the Attorney may: {{additional_powers}}", ur: "اس کے علاوہ مختار یہ امور بھی انجام دے سکتا ہے: {{additional_powers}}",
      } },
      { key: "excluded", kind: "clause", includeWhen: { field: "excluded_matters", op: "truthy" }, body: {
        en: "The Attorney shall not have authority in respect of the following: {{excluded_matters}}", ur: "مختار کو درج ذیل امور کا اختیار حاصل نہیں ہوگا: {{excluded_matters}}",
      } },
      ...closing(),
    ],
  },
};

/* ======================= Special Power of Attorney ======================= */

const special: LibraryTemplate = {
  docSlug: "special-power-of-attorney", variantSlug: "standard",
  def: {
    ...common,
    documentName: bi("Special Power of Attorney", "خصوصی مختار نامہ"),
    variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise someone to do one specific task for you, such as collecting a document or handling one property matter.",
    documentDescriptionUr: "کسی کو کوئی ایک مخصوص کام کرنے کا اختیار دیں، جیسے دستاویز وصول کرنا یا کسی ایک جائیداد کا معاملہ۔",
    formalities: { stampPaper: true, attestation: true, witnesses: 2, lawyerReview: true },
    sections: sections(bi("The specific task", "مخصوص کام")),
    fields: [
      ...parties,
      { key: "matter", section: "powers", type: "textarea", required: true, validation: { minLength: 10, maxLength: 600 },
        label: bi("What is the matter? (describe the specific matter)", "معاملہ کیا ہے؟ (مخصوص معاملہ بیان کریں)"),
        placeholder: "e.g. my application for transfer of Plot No. 45, Block C, Sample Housing Society, Lahore" },
      { key: "acts", section: "powers", type: "textarea", required: true, validation: { minLength: 10, maxLength: 1500 },
        label: bi("What may the attorney do in that matter?", "اس معاملے میں مختار کیا کر سکتا ہے؟"),
        placeholder: "e.g. appear before the society office, sign and submit forms, pay fees and collect the transfer letter" },
      { key: "limitations", section: "powers", type: "textarea", label: bi("Limits or conditions (optional)", "حدود یا شرائط (اختیاری)") },
      { key: "duration", section: "powers", type: "radio", required: true, label: bi("How long should it last?", "یہ کب تک نافذ رہے؟"), options: [
        { value: "until_done", label: bi("Until the task is completed", "کام مکمل ہونے تک") },
        { value: "fixed", label: bi("Until a fixed date", "مقررہ تاریخ تک") },
      ] },
      { key: "end_date", section: "powers", type: "date", label: bi("End date", "اختتامی تاریخ"), validation: { notPast: true },
        showWhen: { field: "duration", op: "eq", value: "fixed" }, requiredWhen: { field: "duration", op: "eq", value: "fixed" } },
      ...exec,
    ],
    clauses: [
      ...appoint("SPECIAL POWER OF ATTORNEY", "خصوصی مختار نامہ"),
      { key: "matter", kind: "clause", body: {
        en: "This power of attorney is granted solely in respect of the following matter: {{matter}}.",
        ur: "یہ مختار نامہ صرف درج ذیل معاملے کے لیے دیا جا رہا ہے: {{matter}}۔",
      } },
      { key: "acts", kind: "clause", body: {
        en: "In that matter, the Attorney is authorised to: {{acts}}; and to sign such applications, forms and receipts and do such incidental acts as are necessary for that purpose, and no other.",
        ur: "اس معاملے میں مختار کو اختیار ہے کہ: {{acts}}؛ اور اس غرض کے لیے ضروری درخواستوں، فارموں اور رسیدوں پر دستخط کرے اور ضمنی امور انجام دے، ان کے علاوہ کچھ نہیں۔",
      } },
      { key: "limits", kind: "clause", includeWhen: { field: "limitations", op: "truthy" }, body: {
        en: "The authority of the Attorney is subject to the following limits and conditions: {{limitations}}", ur: "مختار کا اختیار درج ذیل حدود و شرائط کے تابع ہے: {{limitations}}",
      } },
      { key: "term_done", kind: "clause", includeWhen: { field: "duration", op: "eq", value: "until_done" }, body: {
        en: "This power of attorney shall stand terminated upon completion of the above matter, unless revoked by me earlier in writing.",
        ur: "یہ مختار نامہ مذکورہ معاملہ مکمل ہونے پر ختم ہو جائے گا، الا یہ کہ میں اسے پہلے تحریری طور پر منسوخ کر دوں۔",
      } },
      { key: "term_fixed", kind: "clause", includeWhen: { field: "duration", op: "eq", value: "fixed" }, body: {
        en: "This power of attorney shall remain in force until {{end_date|date}}, unless revoked by me earlier in writing.",
        ur: "یہ مختار نامہ {{end_date|date}} تک نافذ رہے گا، الا یہ کہ میں اسے پہلے تحریری طور پر منسوخ کر دوں۔",
      } },
      ...closing(),
    ],
  },
};

/* ======================= Power of Attorney for Property ======================= */

const property: LibraryTemplate = {
  docSlug: "power-of-attorney-property", variantSlug: "standard",
  def: {
    ...common,
    documentName: bi("Power of Attorney for Property", "جائیداد کے لیے مختار نامہ"),
    variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Let someone manage, rent out, or (if you choose) sell a specific property on your behalf.",
    documentDescriptionUr: "کسی کو اپنی مخصوص جائیداد کا انتظام کرنے، کرایہ پر دینے یا (اگر آپ چاہیں) فروخت کرنے کا اختیار دیں۔",
    formalities: { stampPaper: true, attestation: true, registration: true, witnesses: 2, lawyerReview: true },
    sections: [
      { key: "principal", title: bi("You (the owner)", "آپ (مالک)") },
      { key: "attorney", title: bi("Your attorney", "آپ کا مختار") },
      { key: "property", title: bi("The property", "جائیداد") },
      { key: "powers", title: bi("Powers", "اختیارات") },
      witnessSection(), executionSection,
    ],
    fields: [
      ...parties,
      { key: "property_type", section: "property", type: "select", required: true, label: bi("Type of property", "جائیداد کی قسم"), options: PROPERTY_TYPES },
      { key: "property_description", section: "property", type: "textarea", required: true, validation: { minLength: 10, maxLength: 800 },
        label: bi("Full description (address, plot/house no., khasra/khewat/khatooni no., area)", "مکمل تفصیل (پتہ، پلاٹ/مکان نمبر، خسرہ/کھیوٹ/کھتونی نمبر، رقبہ)") },
      { key: "district", section: "property", type: "text", required: true, label: bi("District", "ضلع") },
      { key: "tehsil", section: "property", type: "text", label: bi("Tehsil (optional)", "تحصیل (اختیاری)") },
      check("pw_manage", "Manage, maintain and pay dues and taxes", "انتظام، دیکھ بھال اور واجبات و ٹیکس کی ادائیگی"),
      check("pw_rent", "Rent it out and collect rent", "کرایہ پر دینا اور کرایہ وصول کرنا"),
      check("pw_records", "Obtain records, fard, NOCs and copies from offices", "دفاتر سے ریکارڈ، فرد، این او سی اور نقول حاصل کرنا"),
      check("pw_sell", "Sell or transfer the property", "جائیداد فروخت یا منتقل کرنا",
        ["A power to sell is serious: you are trusting the attorney with the property itself.", "فروخت کا اختیار سنگین معاملہ ہے: آپ جائیداد ہی مختار کے سپرد کر رہے ہیں۔"]),
      { key: "minimum_price", section: "powers", type: "currency", label: bi("Minimum sale price (optional)", "کم از کم قیمتِ فروخت (اختیاری)"),
        validation: { min: 1 }, showWhen: { field: "pw_sell", op: "truthy" } },
      ...exec,
    ],
    clauses: [
      ...appoint("POWER OF ATTORNEY (PROPERTY)", "مختار نامہ (جائیداد)"),
      { key: "property", kind: "recital", numbered: false, body: {
        en: "in respect of my {{property_type}} described as {{property_description}}, situated in Tehsil {{tehsil?}} District {{district}} (hereinafter called the \"Property\"), namely:",
        ur: "میری {{property_type}} جس کی تفصیل {{property_description}} ہے، واقع تحصیل {{tehsil?}} ضلع {{district}} (جسے آئندہ \"جائیداد\" کہا جائے گا)، کے سلسلے میں، یعنی:",
      } },
      { key: "p_manage", kind: "clause", includeWhen: { field: "pw_manage", op: "truthy" }, body: {
        en: "To look after, maintain and repair the Property, and to pay all rates, taxes, dues and charges payable in respect of it.",
        ur: "جائیداد کی دیکھ بھال، حفاظت اور مرمت کرنا، اور اس سے متعلق تمام محصولات، ٹیکس، واجبات اور اخراجات ادا کرنا۔",
      } },
      { key: "p_rent", kind: "clause", includeWhen: { field: "pw_rent", op: "truthy" }, body: {
        en: "To let out the Property on such rent and terms as the Attorney thinks fit, to sign and renew tenancy agreements, to collect rent and give receipts, and to take lawful steps for the recovery of rent and possession.",
        ur: "جائیداد کو مختار کی صوابدید کے مطابق کرایہ اور شرائط پر کرایہ پر دینا، کرایہ نامے تحریر اور تجدید کرنا، کرایہ وصول کر کے رسید دینا، اور کرایہ و قبضے کی واپسی کے لیے جائز قانونی اقدامات کرنا۔",
      } },
      { key: "p_records", kind: "clause", includeWhen: { field: "pw_records", op: "truthy" }, body: {
        en: "To apply for and obtain copies of records, fard, mutation entries, site plans, no-objection certificates and other documents relating to the Property from the revenue department, development authorities, housing societies and other offices.",
        ur: "محکمہ مال، ترقیاتی اداروں، ہاؤسنگ سوسائٹیوں اور دیگر دفاتر سے جائیداد سے متعلق ریکارڈ، فرد، انتقالات کے اندراج، نقشے، این او سی اور دیگر دستاویزات کی نقول کے لیے درخواست دینا اور حاصل کرنا۔",
      } },
      { key: "p_sell", kind: "clause", includeWhen: { field: "pw_sell", op: "truthy" }, body: {
        en: "To negotiate and agree the sale or transfer of the Property, to receive the sale consideration and give a valid receipt and discharge for it, to execute a sale deed, transfer deed or other instrument of transfer, to present it for registration and admit its execution before the Sub-Registrar, and to appear before revenue officers and housing authorities for mutation or transfer of the Property in the name of the purchaser.",
        ur: "جائیداد کی فروخت یا منتقلی کے لیے بات چیت اور معاہدہ کرنا، زرِ بیع وصول کر کے اس کی رسید و بیباقی دینا، بیع نامہ، انتقال نامہ یا منتقلی کی دیگر دستاویز تحریر کرنا، اسے رجسٹریشن کے لیے پیش کرنا اور سب رجسٹرار کے سامنے اس کی تکمیل کا اقرار کرنا، اور خریدار کے نام انتقال یا منتقلی کے لیے ریونیو افسران اور ہاؤسنگ اتھارٹیز کے سامنے پیش ہونا۔",
      } },
      { key: "p_min_price", kind: "clause", includeWhen: { all: [{ field: "pw_sell", op: "truthy" }, { field: "minimum_price", op: "truthy" }] }, body: {
        en: "The Attorney shall not sell or transfer the Property for a consideration of less than Rs. {{minimum_price|amount}}/- ({{minimum_price|words}}).",
        ur: "مختار جائیداد کو مبلغ {{minimum_price|amount}}/- روپے سے کم معاوضے پر فروخت یا منتقل نہیں کرے گا۔",
      } },
      { key: "no_sell", kind: "clause", includeWhen: { field: "pw_sell", op: "falsy" }, body: {
        en: "The Attorney shall NOT sell, gift, mortgage, exchange or otherwise transfer the Property or any part of it.",
        ur: "مختار جائیداد یا اس کے کسی حصے کو فروخت، ہبہ، رہن، تبادلہ یا کسی اور طرح منتقل نہیں کرے گا۔",
      } },
      { key: "account", kind: "clause", body: {
        en: "The Attorney shall keep proper account of all money received and spent in respect of the Property and shall render such account to me whenever asked.",
        ur: "مختار جائیداد کے سلسلے میں وصول اور خرچ کی گئی تمام رقوم کا باقاعدہ حساب رکھے گا اور جب بھی مطالبہ کیا جائے مجھے پیش کرے گا۔",
      } },
      ...closing(),
    ],
  },
};

/* ======================= Power of Attorney for Bank Transactions ======================= */

const bank: LibraryTemplate = {
  docSlug: "power-of-attorney-bank", variantSlug: "standard",
  def: {
    ...common,
    documentName: bi("Power of Attorney for Bank Transactions", "بینک لین دین کے لیے مختار نامہ"),
    variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Authorise someone to operate your bank account. Many banks require their own form, so check with your branch first.",
    documentDescriptionUr: "کسی کو اپنا بینک اکاؤنٹ چلانے کا اختیار دیں۔ اکثر بینک اپنا فارم لازمی قرار دیتے ہیں، پہلے برانچ سے معلوم کریں۔",
    formalities: { stampPaper: true, attestation: true, witnesses: 2, lawyerReview: true },
    sections: [
      { key: "principal", title: bi("You (account holder)", "آپ (اکاؤنٹ ہولڈر)") },
      { key: "attorney", title: bi("Your attorney", "آپ کا مختار") },
      { key: "powers", title: bi("Bank and powers", "بینک اور اختیارات") },
      witnessSection(), executionSection,
    ],
    fields: [
      ...parties,
      { key: "bank_name", section: "powers", type: "text", required: true, label: bi("Bank", "بینک") },
      { key: "branch", section: "powers", type: "text", required: true, label: bi("Branch (name / code and city)", "برانچ (نام / کوڈ اور شہر)") },
      { key: "account_title", section: "powers", type: "text", required: true, label: bi("Account title", "اکاؤنٹ ٹائٹل") },
      { key: "account_numbers", section: "powers", type: "text", required: true, sensitive: true, label: bi("Account number(s) / IBAN", "اکاؤنٹ نمبر / آئی بی اے این") },
      check("b_deposit", "Deposit money and instruments", "رقم اور دستاویزات جمع کرانا"),
      check("b_withdraw", "Withdraw money and sign cheques", "رقم نکلوانا اور چیک پر دستخط کرنا"),
      check("b_statements", "Obtain statements and certificates", "اسٹیٹمنٹ اور سرٹیفکیٹ حاصل کرنا"),
      check("b_close", "Close the account", "اکاؤنٹ بند کرنا"),
      { key: "per_transaction_limit", section: "powers", type: "currency", label: bi("Maximum per withdrawal (optional)", "فی نکلوائی زیادہ سے زیادہ رقم (اختیاری)"),
        validation: { min: 1 }, showWhen: { field: "b_withdraw", op: "truthy" } },
      { key: "end_date", section: "powers", type: "date", label: bi("Valid until (optional)", "تاریخِ اختتام (اختیاری)"), validation: { notPast: true } },
      ...exec,
    ],
    clauses: [
      ...appoint("POWER OF ATTORNEY (BANK ACCOUNT)", "مختار نامہ (بینک اکاؤنٹ)"),
      { key: "account", kind: "recital", numbered: false, body: {
        en: "in respect of my account(s) titled {{account_title}}, bearing No./IBAN {{account_numbers}}, maintained with {{bank_name}}, {{branch}} (hereinafter called the \"Account\"), subject always to the rules and requirements of the bank:",
        ur: "میرے اکاؤنٹ/اکاؤنٹس بعنوان {{account_title}}، نمبر/آئی بی اے این {{account_numbers}}، جو {{bank_name}}، {{branch}} میں ہیں (جسے آئندہ \"اکاؤنٹ\" کہا جائے گا) کے سلسلے میں، بینک کے قواعد و ضوابط کے تابع:",
      } },
      { key: "p_dep", kind: "clause", includeWhen: { field: "b_deposit", op: "truthy" }, body: {
        en: "To deposit cash, cheques and other instruments into the Account.", ur: "اکاؤنٹ میں نقد رقم، چیک اور دیگر دستاویزات جمع کرانا۔" } },
      { key: "p_wd", kind: "clause", includeWhen: { field: "b_withdraw", op: "truthy" }, body: {
        en: "To withdraw money from the Account and to sign cheques, withdrawal slips and payment instructions.", ur: "اکاؤنٹ سے رقم نکلوانا اور چیک، واؤچر اور ادائیگی کی ہدایات پر دستخط کرنا۔" } },
      { key: "p_limit", kind: "clause", includeWhen: { all: [{ field: "b_withdraw", op: "truthy" }, { field: "per_transaction_limit", op: "truthy" }] }, body: {
        en: "No single withdrawal or payment by the Attorney shall exceed Rs. {{per_transaction_limit|amount}}/- ({{per_transaction_limit|words}}).",
        ur: "مختار کی جانب سے کوئی ایک نکلوائی یا ادائیگی مبلغ {{per_transaction_limit|amount}}/- روپے سے زائد نہیں ہوگی۔" } },
      { key: "p_stmt", kind: "clause", includeWhen: { field: "b_statements", op: "truthy" }, body: {
        en: "To obtain account statements, balance and tax certificates and other information relating to the Account.", ur: "اکاؤنٹ کی اسٹیٹمنٹ، بیلنس و ٹیکس سرٹیفکیٹ اور دیگر معلومات حاصل کرنا۔" } },
      { key: "p_close", kind: "clause", includeWhen: { field: "b_close", op: "truthy" }, body: {
        en: "To close the Account and receive the balance standing to its credit.", ur: "اکاؤنٹ بند کروانا اور اس میں موجود بقایا رقم وصول کرنا۔" } },
      { key: "no_loans", kind: "clause", body: {
        en: "The Attorney shall not obtain any loan, overdraft or other financing in my name, nor pledge any deposit, unless separately authorised by me in writing.",
        ur: "مختار میری الگ تحریری اجازت کے بغیر میرے نام پر کوئی قرض، اوور ڈرافٹ یا دیگر مالی سہولت حاصل نہیں کرے گا اور نہ ہی کسی ڈپازٹ کو رہن رکھے گا۔" } },
      { key: "valid_until", kind: "clause", includeWhen: { field: "end_date", op: "truthy" }, body: {
        en: "This power of attorney shall remain in force until {{end_date|date}}.", ur: "یہ مختار نامہ {{end_date|date}} تک نافذ رہے گا۔" } },
      ...closing(),
    ],
  },
};

export const POWER_OF_ATTORNEY: LibraryTemplate[] = [general, special, property, bank];
