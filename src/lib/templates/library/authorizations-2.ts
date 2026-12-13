import {
  amount, bi, cl, describe, executionFields, executionSection, person, rs, SEED_TAG, witnessClause, witnessFields, witnessSection, type LibraryTemplate,
} from "./common";
import { LETTER_BASIS } from "./authorizations";

/* ---------------- Authorization for collection of documents ---------------- */
const collection: LibraryTemplate = {
  docSlug: "authorization-collection-documents", variantSlug: "standard",
  def: {
    documentName: bi("Authorization Letter for Collection of Documents", "دستاویزات کی وصولی کا اجازت نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Let someone collect your passport, CNIC, degree, result card or other documents on your behalf.",
    documentDescriptionUr: "کسی کو اپنی جانب سے پاسپورٹ، شناختی کارڈ، ڈگری، رزلٹ کارڈ یا دیگر دستاویزات وصول کرنے کی اجازت دیں۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "authoriser", title: bi("You", "آپ") }, { key: "authorised", title: bi("Person collecting", "وصول کنندہ") }, { key: "docs", title: bi("Documents", "دستاویزات") }, executionSection],
    fields: [
      ...person("authoriser", "authoriser", { phone: "optional" }), ...person("authorised", "authorised"),
      { key: "addressee", section: "docs", type: "textarea", required: true, label: bi("Office / organisation", "دفتر / ادارہ") },
      { key: "documents", section: "docs", type: "textarea", required: true, label: bi("Documents to collect (with reference / tracking numbers)", "وصول کی جانے والی دستاویزات (حوالہ / ٹریکنگ نمبر کے ساتھ)") },
      { key: "reason", section: "docs", type: "text", label: bi("Why you can't collect them yourself (optional)", "آپ خود کیوں وصول نہیں کر سکتے (اختیاری)") },
      ...executionFields(),
    ],
    clauses: [
      { key: "head", kind: "preamble", numbered: false, body: { en: "Date: {{execution_date|date}}\n\nTo:\n{{addressee}}", ur: "تاریخ: {{execution_date|date}}\n\nبنام:\n{{addressee}}" } },
      { key: "title", kind: "title", body: { en: "AUTHORIZATION FOR COLLECTION OF DOCUMENTS", ur: "اجازت نامہ برائے وصولیٔ دستاویزات" } },
      { key: "body", kind: "recital", numbered: false, body: {
        en: `I, ${describe("authoriser").en}, authorise ${describe("authorised").en}, to collect the following documents on my behalf: {{documents}}`,
        ur: `میں، ${describe("authoriser").ur}، ${describe("authorised").ur} کو اپنی جانب سے درج ذیل دستاویزات وصول کرنے کی اجازت دیتا/دیتی ہوں: {{documents}}` } },
      { key: "reason", kind: "recital", numbered: false, includeWhen: { field: "reason", op: "truthy" }, body: { en: "I am unable to collect them personally because {{reason}}.", ur: "میں یہ ذاتی طور پر وصول نہیں کر سکتا/سکتی کیونکہ {{reason}}۔" } },
      { key: "bind", kind: "recital", numbered: false, body: {
        en: "Delivery of the documents to the authorised person shall be treated as delivery to me. Please verify the authorised person's original CNIC. Copies of both CNICs are attached.",
        ur: "مجاز شخص کو دستاویزات کی حوالگی مجھے حوالگی تصور ہوگی۔ براہِ کرم مجاز شخص کا اصل شناختی کارڈ چیک کر لیں۔ دونوں کے شناختی کارڈ کی نقول منسلک ہیں۔" } },
      { key: "sign", kind: "signature_block", body: {
        en: "______________________\n{{authoriser_name}}\nCNIC: {{authoriser_cnic}}\n\nSpecimen signature of the authorised person:\n______________________\n{{authorised_name}}",
        ur: "______________________\n{{authoriser_name}}\nشناختی کارڈ: {{authoriser_cnic}}\n\nمجاز شخص کے نمونہ دستخط:\n______________________\n{{authorised_name}}" } },
    ],
  },
};

/* ---------------- Declaration of ownership ---------------- */
const ownership: LibraryTemplate = {
  docSlug: "declaration-of-ownership", variantSlug: "standard",
  def: {
    documentName: bi("Declaration of Ownership", "اعلانِ ملکیت"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "A signed declaration that you own a particular asset (vehicle, equipment, livestock, goods). For a sworn version use the Affidavit of Ownership.",
    documentDescriptionUr: "دستخط شدہ اعلان کہ آپ کسی مخصوص اثاثے (گاڑی، سامان، مویشی، اشیاء) کے مالک ہیں۔ حلفیہ صورت کے لیے ملکیت کا بیانِ حلفی استعمال کریں۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { witnesses: 2, lawyerReview: true },
    sections: [{ key: "declarant", title: bi("You", "آپ") }, { key: "asset", title: bi("The asset", "اثاثہ") }, witnessSection(), executionSection],
    fields: [
      ...person("declarant", "declarant"),
      { key: "asset", section: "asset", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("Asset description (with identifying numbers)", "اثاثے کی تفصیل (شناختی نمبروں کے ساتھ)") },
      { key: "acquired", section: "asset", type: "text", required: true, label: bi("How and when acquired", "کیسے اور کب حاصل کیا") },
      { key: "addressee", section: "asset", type: "text", label: bi("Addressed to (optional)", "بنام (اختیاری)") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "DECLARATION OF OWNERSHIP", ur: "اعلانِ ملکیت" } },
      { key: "to", kind: "preamble", numbered: false, includeWhen: { field: "addressee", op: "truthy" }, body: { en: "To: {{addressee}}", ur: "بنام: {{addressee}}" } },
      { key: "pre", kind: "recital", numbered: false, body: { en: `I, ${describe("declarant").en}, declare as follows:`, ur: `میں، ${describe("declarant").ur}، اعلان کرتا/کرتی ہوں کہ:` } },
      cl("own", "I am the sole lawful owner of {{asset}}.", "میں {{asset}} کا واحد جائز مالک ہوں۔"),
      cl("acq", "I acquired it as follows: {{acquired}}.", "میں نے یہ اس طرح حاصل کیا: {{acquired}}۔"),
      cl("clear", "No other person has any claim to it, and it is free from any charge or dispute.", "اس پر کسی دوسرے شخص کا کوئی دعویٰ نہیں، اور یہ ہر بار اور تنازعہ سے پاک ہے۔"),
      cl("liab", "If this declaration proves false, I alone shall be responsible for the consequences.", "اگر یہ اعلان غلط ثابت ہو تو اس کے نتائج کا ذمہ دار صرف میں ہوں گا/گی۔"),
      { key: "sign", kind: "signature_block", body: { en: "Signed at {{city}} on {{execution_date|date}}.\n\n______________________\n{{declarant_name}}\nCNIC: {{declarant_cnic}}", ur: "مقام {{city}}، بتاریخ {{execution_date|date}}۔\n\n______________________\n{{declarant_name}}\nشناختی کارڈ: {{declarant_cnic}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- Consent letter ---------------- */
const consent: LibraryTemplate = {
  docSlug: "consent-letter", variantSlug: "standard",
  def: {
    documentName: bi("Consent Letter", "رضامندی نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Give written consent for something — e.g. a family member's travel, use of your property, or use of your photo or information.",
    documentDescriptionUr: "کسی امر کے لیے تحریری رضامندی دیں — مثلاً خاندان کے فرد کا سفر، آپ کی جائیداد کا استعمال، یا آپ کی تصویر یا معلومات کا استعمال۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "giver", title: bi("You (giving consent)", "آپ (رضامندی دینے والا)") }, { key: "consent", title: bi("The consent", "رضامندی") }, executionSection],
    fields: [
      ...person("giver", "giver", { phone: "optional" }),
      { key: "addressee", section: "consent", type: "text", label: bi("Addressed to (optional)", "بنام (اختیاری)"), placeholder: "To whom it may concern" },
      { key: "beneficiary", section: "consent", type: "text", required: true, label: bi("Consent given to / in respect of", "رضامندی کس کے حق میں / کس بارے میں") },
      { key: "consent_to", section: "consent", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("I consent to…", "میں رضامند ہوں کہ…") },
      { key: "valid_until", section: "consent", type: "date", label: bi("Valid until (optional)", "تاریخِ اختتام (اختیاری)") },
      { key: "revocable", section: "consent", type: "checkbox", label: bi("I may withdraw this consent in writing at any time", "میں کسی بھی وقت تحریری طور پر یہ رضامندی واپس لے سکتا/سکتی ہوں") },
      ...executionFields(),
    ],
    clauses: [
      { key: "head", kind: "preamble", numbered: false, body: { en: "Date: {{execution_date|date}}\n{{addressee?}}", ur: "تاریخ: {{execution_date|date}}\n{{addressee?}}" } },
      { key: "title", kind: "title", body: { en: "CONSENT LETTER", ur: "رضامندی نامہ" } },
      { key: "body", kind: "recital", numbered: false, body: {
        en: `I, ${describe("giver").en}, hereby give my free and informed consent, in respect of {{beneficiary}}, to {{consent_to}}.`,
        ur: `میں، ${describe("giver").ur}، بذریعہ ہذا {{beneficiary}} کے سلسلے میں آزادانہ اور باخبر رضامندی دیتا/دیتی ہوں کہ {{consent_to}}۔` } },
      { key: "valid", kind: "recital", numbered: false, includeWhen: { field: "valid_until", op: "truthy" }, body: { en: "This consent is valid until {{valid_until|date}}.", ur: "یہ رضامندی {{valid_until|date}} تک مؤثر ہے۔" } },
      { key: "rev", kind: "recital", numbered: false, includeWhen: { field: "revocable", op: "truthy" }, body: { en: "I may withdraw this consent at any time by written notice.", ur: "میں کسی بھی وقت تحریری اطلاع سے یہ رضامندی واپس لے سکتا/سکتی ہوں۔" } },
      { key: "sign", kind: "signature_block", body: { en: "______________________\n{{giver_name}}\nCNIC: {{giver_cnic}}", ur: "______________________\n{{giver_name}}\nشناختی کارڈ: {{giver_cnic}}" } },
    ],
  },
};

/* ---------------- Indemnity bond ---------------- */
const indemnity: LibraryTemplate = {
  docSlug: "indemnity-bond", variantSlug: "standard",
  def: {
    documentName: bi("Indemnity Bond", "ضمانت نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Promise to compensate an organisation for any loss if something it does at your request (e.g. issuing a duplicate document or releasing funds) turns out to be wrong.",
    documentDescriptionUr: "کسی ادارے سے وعدہ کہ اگر آپ کی درخواست پر اس کا کوئی عمل (مثلاً نقل دستاویز جاری کرنا یا رقم جاری کرنا) غلط ثابت ہوا تو آپ نقصان کی تلافی کریں گے۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, formalities: { stampPaper: true, attestation: true, witnesses: 2, lawyerReview: true },
    legalBasis: "Contract Act, 1872, ss. 124–125 (contract of indemnity); Stamp Act, 1899 (indemnity bond article, as amended provincially). Banks, universities and authorities often prescribe their own wording — reviewing lawyer to confirm.",
    sections: [{ key: "indemnifier", title: bi("You (indemnifier)", "آپ (ضامن)") }, { key: "matter", title: bi("The matter", "معاملہ") }, witnessSection(), executionSection],
    fields: [
      ...person("indemnifier", "indemnifier"),
      { key: "in_favour", section: "matter", type: "text", required: true, label: bi("In favour of (organisation)", "کس ادارے کے حق میں") },
      { key: "action", section: "matter", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("What they are doing at your request", "آپ کی درخواست پر ادارہ کیا کر رہا ہے"), placeholder: "e.g. issuing a duplicate degree in place of the lost original No. 12345" },
      { ...amount("limit", "matter", bi("Maximum amount of indemnity (PKR, optional)", "ضمانت کی زیادہ سے زیادہ رقم (روپے، اختیاری)"), false) },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "INDEMNITY BOND", ur: "ضمانت نامہ" } },
      { key: "pre", kind: "preamble", numbered: false, body: {
        en: `KNOW ALL MEN BY THESE PRESENTS that I, ${describe("indemnifier").en} (the "Indemnifier"), execute this bond in favour of {{in_favour}} (the "Beneficiary").`,
        ur: `بذریعہ ہذا سب پر واضح ہو کہ میں، ${describe("indemnifier").ur} ("ضامن")، یہ ضمانت نامہ {{in_favour}} ("مستفید") کے حق میں تحریر کرتا/کرتی ہوں۔` } },
      cl("whereas", "At my request, the Beneficiary has agreed to the following: {{action}}.", "میری درخواست پر مستفید نے درج ذیل پر رضامندی ظاہر کی ہے: {{action}}۔"),
      cl("indemnify", "In consideration of this, I undertake to indemnify and keep the Beneficiary indemnified against all claims, losses, costs and expenses it may suffer as a result of acting on my request.", "اس کے عوض میں اقرار کرتا/کرتی ہوں کہ میری درخواست پر عمل کرنے کے نتیجے میں مستفید کو پیش آنے والے تمام دعووں، نقصانات، اخراجات اور مصارف کی تلافی کروں گا/گی اور اسے محفوظ رکھوں گا/گی۔"),
      cl("limit", `My liability under this bond shall not exceed ${rs("limit").en}.`, `اس ضمانت نامے کے تحت میری ذمہ داری ${rs("limit").ur} سے زائد نہیں ہوگی۔`, { field: "limit", op: "truthy" }),
      cl("return", "If the original document or money is found or recovered, I shall return it to the Beneficiary.", "اگر اصل دستاویز یا رقم مل جائے یا وصول ہو جائے تو میں اسے مستفید کو واپس کر دوں گا/گی۔"),
      cl("heirs", "This bond binds me and my heirs, executors and legal representatives.", "یہ ضمانت نامہ مجھ پر اور میرے ورثاء، وصی اور قانونی نمائندوں پر لازم ہے۔"),
      { key: "sign", kind: "signature_block", body: { en: "Signed at {{city}}, {{province}} on {{execution_date|date}}.\n\n______________________\nINDEMNIFIER\n{{indemnifier_name}}\nCNIC: {{indemnifier_cnic}}", ur: "مقام {{city}}، {{province}}، بتاریخ {{execution_date|date}} دستخط کیے گئے۔\n\n______________________\nضامن\n{{indemnifier_name}}\nشناختی کارڈ: {{indemnifier_cnic}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- General declaration ---------------- */
const general: LibraryTemplate = {
  docSlug: "general-declaration", variantSlug: "standard",
  def: {
    documentName: bi("General Declaration", "عام اقرار نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "A signed (not sworn) declaration of facts in your own words, for offices that ask for a written declaration.",
    documentDescriptionUr: "اپنے الفاظ میں حقائق کا دستخط شدہ (غیر حلفیہ) اقرار، ان دفاتر کے لیے جو تحریری اقرار طلب کرتے ہیں۔",
    languages: ["en", "ur"], legalBasis: LETTER_BASIS, changeNotes: SEED_TAG, formalities: { lawyerReview: true },
    sections: [{ key: "declarant", title: bi("You", "آپ") }, { key: "items", title: bi("Your statements", "آپ کے بیانات"), repeat: { min: 1, max: 12, itemLabel: bi("Statement", "بیان") } }, executionSection],
    fields: [
      ...person("declarant", "declarant"),
      { key: "addressee", section: "declarant", type: "text", label: bi("Addressed to (optional)", "بنام (اختیاری)") },
      { key: "item", section: "items", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("Statement", "بیان") },
      ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "DECLARATION", ur: "اقرار نامہ" } },
      { key: "to", kind: "preamble", numbered: false, includeWhen: { field: "addressee", op: "truthy" }, body: { en: "To: {{addressee}}", ur: "بنام: {{addressee}}" } },
      { key: "pre", kind: "recital", numbered: false, body: { en: `I, ${describe("declarant").en}, hereby declare that:`, ur: `میں، ${describe("declarant").ur}، بذریعہ ہذا اقرار کرتا/کرتی ہوں کہ:` } },
      { key: "item", kind: "clause", repeatOver: "items", body: { en: "{{item}}", ur: "{{item}}" } },
      cl("true", "The above is true and correct to the best of my knowledge, and I understand that I am responsible for its accuracy.", "مندرجہ بالا میرے بہترین علم کے مطابق درست ہے، اور میں سمجھتا/سمجھتی ہوں کہ اس کی درستگی کی ذمہ داری مجھ پر ہے۔"),
      { key: "sign", kind: "signature_block", body: { en: "Signed at {{city}} on {{execution_date|date}}.\n\n______________________\n{{declarant_name}}\nCNIC: {{declarant_cnic}}", ur: "مقام {{city}}، بتاریخ {{execution_date|date}}۔\n\n______________________\n{{declarant_name}}\nشناختی کارڈ: {{declarant_cnic}}" } },
    ],
  },
};

export const AUTHORIZATIONS_2: LibraryTemplate[] = [collection, ownership, consent, indemnity, general];
