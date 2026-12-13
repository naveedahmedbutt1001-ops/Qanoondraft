import {
  amount, bi, cl, describe, executionFields, executionSection, person, rs, SEED_TAG, twoPartyDeed, witnessClause, witnessFields, witnessSection,
  type LibraryTemplate,
} from "./common";

/* ---------------- Divorce-related notice (MFLO s. 7) ---------------- */
const divorceNotice: LibraryTemplate = {
  docSlug: "divorce-notice", variantSlug: "standard",
  def: {
    documentName: bi("Divorce-Related Notice", "طلاق سے متعلق نوٹس"), variantName: bi("Notice to Union Council (s. 7 MFLO)", "نوٹس بنام یونین کونسل (دفعہ 7)"),
    documentDescriptionEn: "The written notice of talaq (or of a wife's delegated divorce, talaq-e-tafweez) to the Chairman of the Union Council, with a copy to the other spouse, as required by law.",
    documentDescriptionUr: "طلاق (یا بیوی کی تفویض شدہ طلاق، طلاقِ تفویض) کا تحریری نوٹس چیئرمین یونین کونسل کے نام، دوسرے فریق کو نقل کے ساتھ، جیسا کہ قانوناً لازم ہے۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG,
    legalBasis: "Muslim Family Laws Ordinance, 1961, s. 7 (notice in writing to the Chairman of the Union Council and copy to the wife; talaq effective after 90 days from delivery of notice unless revoked earlier; if wife pregnant, not before end of pregnancy; Arbitration Council for reconciliation). Talaq-e-tafweez where the right of divorce is delegated in the nikahnama (column 18). Reviewing lawyer: this is a serious step with irreversible consequences; confirm facts, counselling and delivery requirements.",
    formalities: { lawyerReview: true },
    sections: [
      { key: "sender", title: bi("You (sending the notice)", "آپ (نوٹس دینے والا/والی)") },
      { key: "spouse", title: bi("Your spouse", "آپ کا شریکِ حیات") },
      { key: "details", title: bi("Marriage and notice", "نکاح اور نوٹس") }, executionSection,
    ],
    fields: [
      ...person("sender", "sender"), ...person("spouse", "spouse"),
      { key: "notice_type", section: "details", type: "radio", required: true, label: bi("Type", "نوعیت"), options: [
        { value: "talaq", label: bi("Husband giving notice of talaq", "شوہر کی جانب سے طلاق کا نوٹس") },
        { value: "tafweez", label: bi("Wife exercising delegated right of divorce (talaq-e-tafweez)", "بیوی کی جانب سے حقِ طلاقِ تفویض کا استعمال") },
      ] },
      { key: "union_council", section: "details", type: "text", required: true, label: bi("Union Council (name/number, area)", "یونین کونسل (نام/نمبر، علاقہ)") },
      { key: "nikah_date", section: "details", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of nikah", "تاریخِ نکاح") },
      { key: "nikahnama", section: "details", type: "text", label: bi("Nikahnama registration details (optional)", "نکاح نامہ اندراج کی تفصیل (اختیاری)") },
      { key: "pronounced_on", section: "details", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of pronouncement", "تاریخِ اعلان") },
      { key: "children", section: "details", type: "textarea", label: bi("Children of the marriage (names, ages) — optional", "شادی سے بچے (نام، عمریں) — اختیاری") },
      { key: "dower_status", section: "details", type: "select", required: true, label: bi("Dower (haq mehr)", "حق مہر"), options: [
        { value: "paid", label: bi("has been paid in full", "مکمل ادا ہو چکا ہے") }, { value: "unpaid", label: bi("remains payable", "ابھی واجب الادا ہے") },
      ] },
      ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "NOTICE UNDER SECTION 7 OF THE MUSLIM FAMILY LAWS ORDINANCE, 1961", ur: "نوٹس زیرِ دفعہ 7 مسلم عائلی قوانین آرڈیننس 1961" } },
      { key: "to", kind: "preamble", numbered: false, body: {
        en: "Date: {{execution_date|date}}\n\nTo:\nThe Chairman, {{union_council}}\n\nCopy to: {{spouse_name}}, {{spouse_address}}",
        ur: "تاریخ: {{execution_date|date}}\n\nبخدمت:\nچیئرمین، {{union_council}}\n\nنقل بنام: {{spouse_name}}، {{spouse_address}}" } },
      { key: "from", kind: "recital", numbered: false, body: { en: `From: ${describe("sender").en}`, ur: `منجانب: ${describe("sender").ur}` } },
      cl("marriage", "That I was married to {{spouse_name}} on {{nikah_date|date}}.", "یہ کہ میرا نکاح {{spouse_name}} کے ساتھ {{nikah_date|date}} کو ہوا۔"),
      cl("nikahnama", "Nikahnama registration: {{nikahnama}}.", "نکاح نامہ اندراج: {{nikahnama}}۔", { field: "nikahnama", op: "truthy" }),
      cl("talaq", "That on {{pronounced_on|date}} I pronounced talaq upon my wife, {{spouse_name}}, and I hereby give notice of the same as required by section 7 of the Muslim Family Laws Ordinance, 1961.",
        "یہ کہ {{pronounced_on|date}} کو میں نے اپنی بیوی {{spouse_name}} کو طلاق دی، اور مسلم عائلی قوانین آرڈیننس 1961 کی دفعہ 7 کے مطابق بذریعہ ہذا اس کا نوٹس دیتا ہوں۔", { field: "notice_type", op: "eq", value: "talaq" }),
      cl("tafweez", "That the right of divorce was delegated to me in my nikahnama, and on {{pronounced_on|date}} I exercised that right and divorced my husband, {{spouse_name}}. I hereby give notice of the same as required by section 7 of the Muslim Family Laws Ordinance, 1961.",
        "یہ کہ میرے نکاح نامے میں مجھے حقِ طلاق تفویض کیا گیا تھا، اور {{pronounced_on|date}} کو میں نے یہ حق استعمال کرتے ہوئے اپنے شوہر {{spouse_name}} کو طلاق دی۔ مسلم عائلی قوانین آرڈیننس 1961 کی دفعہ 7 کے مطابق بذریعہ ہذا اس کا نوٹس دیتی ہوں۔", { field: "notice_type", op: "eq", value: "tafweez" }),
      cl("children", "That the following children were born of the marriage: {{children}}", "یہ کہ اس شادی سے درج ذیل بچے پیدا ہوئے: {{children}}", { field: "children", op: "truthy" }),
      cl("dower", "That the dower {{dower_status}}.", "یہ کہ حق مہر {{dower_status}}۔"),
      cl("request", "You are requested to take further action in accordance with law, including constituting the Arbitration Council.", "آپ سے گزارش ہے کہ قانون کے مطابق مزید کارروائی کریں، بشمول ثالثی کونسل کی تشکیل۔"),
      { key: "sign", kind: "signature_block", body: { en: "______________________\n{{sender_name}}\nCNIC: {{sender_cnic}}", ur: "______________________\n{{sender_name}}\nشناختی کارڈ: {{sender_cnic}}" } },
    ],
  },
};

/* ---------------- Gift declaration (movable property) ---------------- */
const giftDeclaration = twoPartyDeed({
  docSlug: "gift-declaration", name: bi("Gift Declaration", "اقرار نامہ ہبہ"),
  desc: bi("Record a gift of money, gold, a vehicle, shares or other movable property, with the donee's acceptance and delivery.", "رقم، سونا، گاڑی، شیئرز یا دیگر منقولہ جائیداد کے ہبہ کا اندراج، موہوب لہ کی قبولیت اور حوالگی کے ساتھ۔"),
  basis: "Transfer of Property Act, 1882, ss. 122–129 (s. 129 saves Muhammadan law); hiba requires declaration, acceptance and delivery of possession. For immovable property use the Property Gift Deed. Tax: gifts may need disclosure in wealth statements (Income Tax Ordinance, 2001) — reviewing lawyer/tax adviser to confirm.",
  formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
  first: { key: "donor", en: "Donor", ur: "واہب" }, second: { key: "donee", en: "Donee", ur: "موہوب لہ" },
  middleSections: [{ key: "gift", title: bi("The gift", "ہبہ") }],
  fields: [
    { key: "relationship", section: "gift", type: "text", required: true, label: bi("Donee's relation to the donor", "موہوب لہ کا واہب سے رشتہ") },
    { key: "items", section: "gift", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("What is being gifted", "ہبہ کی جانے والی اشیاء"), placeholder: "e.g. Toyota Corolla 2022, reg. No. LEC-22-1234; 10 tola gold jewellery" },
    { ...amount("value", "gift", bi("Approximate value (PKR, optional)", "اندازاً قیمت (روپے، اختیاری)"), false) },
    { key: "delivery", section: "gift", type: "text", required: true, label: bi("How possession was delivered", "قبضہ کیسے دیا گیا"), placeholder: "e.g. keys and registration book handed over today / bank transfer on 20-11-2026" },
  ],
  clauses: [
    cl("gift", "The Donor, out of love and affection for the Donee, who is the Donor's {{relationship}}, and without consideration, hereby gifts the following to the Donee absolutely: {{items}}.", "واہب، موہوب لہ سے، جو واہب کے {{relationship}} ہیں، محبت و شفقت کی بنا پر اور بغیر معاوضے کے، درج ذیل اشیاء مکمل طور پر موہوب لہ کو ہبہ کرتا ہے: {{items}}۔"),
    cl("value", `The approximate value of the gift is ${rs("value").en}.`, `ہبہ کی اندازاً قیمت ${rs("value").ur} ہے۔`, { field: "value", op: "truthy" }),
    cl("accept", "The Donee accepts the gift.", "موہوب لہ ہبہ قبول کرتا ہے۔"),
    cl("delivery", "Possession of the gifted property has been delivered to the Donee: {{delivery}}.", "ہبہ کردہ اشیاء کا قبضہ موہوب لہ کو دے دیا گیا ہے: {{delivery}}۔"),
    cl("final", "The gift is final, and the Donor shall sign any document needed to complete transfer of registration or title in the Donee's name.", "یہ ہبہ حتمی ہے، اور واہب موہوب لہ کے نام رجسٹریشن یا ملکیت کی منتقلی کے لیے درکار ہر دستاویز پر دستخط کرے گا۔"),
  ],
});

/* ---------------- Family settlement (multi-party) ---------------- */
const settlement: LibraryTemplate = {
  docSlug: "family-settlement-agreement", variantSlug: "standard",
  def: {
    documentName: bi("Family Settlement Agreement", "خاندانی تصفیہ نامہ"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Record how family members (e.g. legal heirs) have agreed to divide property or settle a dispute, signed by everyone.",
    documentDescriptionUr: "خاندان کے افراد (مثلاً قانونی ورثاء) نے جائیداد کی تقسیم یا تنازعہ کے تصفیہ پر جو اتفاق کیا اس کا اندراج، سب کے دستخطوں کے ساتھ۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG,
    legalBasis: "Contract Act, 1872; family settlements are generally upheld where bona fide and made to resolve disputes among family members; Registration Act, 1908, s. 17 — a settlement that itself creates/transfers interests in immovable property may require registration and stamp duty; mutation under provincial land revenue law. Shares under the applicable personal law should be respected; a settlement that deprives heirs (especially female heirs) of shares is open to challenge. Reviewing lawyer to confirm.",
    formalities: { stampPaper: true, registration: true, witnesses: 2, lawyerReview: true },
    sections: [
      { key: "parties", title: bi("Family members (parties)", "خاندان کے افراد (فریقین)"), repeat: { min: 2, max: 15, itemLabel: bi("Party", "فریق") } },
      { key: "background", title: bi("Background", "پس منظر") },
      { key: "terms", title: bi("What each party gets", "ہر فریق کو کیا ملے گا"), repeat: { min: 1, max: 30, itemLabel: bi("Term", "شرط") } },
      witnessSection(), executionSection,
    ],
    fields: [
      { key: "p_name", section: "parties", type: "text", required: true, label: bi("Name", "نام") },
      { key: "p_parent", section: "parties", type: "text", required: true, label: bi("Father's / husband's name", "والد / شوہر کا نام") },
      { key: "p_cnic", section: "parties", type: "cnic", required: true, sensitive: true, label: bi("CNIC", "شناختی کارڈ") },
      { key: "p_relation", section: "parties", type: "text", required: true, label: bi("Relationship (e.g. son of the deceased)", "رشتہ (مثلاً مرحوم کا بیٹا)") },
      { key: "background", section: "background", type: "textarea", required: true, validation: { minLength: 20 }, label: bi("Background (e.g. property left by the deceased, the dispute)", "پس منظر (مثلاً مرحوم کی چھوڑی ہوئی جائیداد، تنازعہ)") },
      { key: "term", section: "terms", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("Term", "شرط"), placeholder: "e.g. House No. 12, Model Town, Lahore shall belong exclusively to Ali Raza" },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "FAMILY SETTLEMENT AGREEMENT", ur: "خاندانی تصفیہ نامہ" } },
      { key: "intro", kind: "preamble", numbered: false, body: { en: "This Family Settlement Agreement is made at {{city}} on {{execution_date|date}} between the following members of the family:", ur: "یہ خاندانی تصفیہ نامہ بمقام {{city}} بتاریخ {{execution_date|date}} خاندان کے درج ذیل افراد کے درمیان تحریر کیا گیا:" } },
      { key: "party", kind: "note", repeatOver: "parties", body: { en: "    {{$index}}. {{p_name}}, son/daughter/wife of {{p_parent}}, CNIC {{p_cnic}} ({{p_relation}})", ur: "    {{$index}}۔ {{p_name}} ولد/دختر/زوجہ {{p_parent}}، شناختی کارڈ {{p_cnic}} ({{p_relation}})" } },
      { key: "bg", kind: "recital", numbered: false, body: { en: "WHEREAS {{background}}", ur: "چونکہ {{background}}" } },
      { key: "agree", kind: "recital", numbered: false, body: { en: "AND WHEREAS, to maintain peace and harmony in the family and to settle all matters finally, the parties have freely agreed as follows:", ur: "اور چونکہ خاندان میں امن و ہم آہنگی برقرار رکھنے اور تمام معاملات کو حتمی طور پر طے کرنے کے لیے فریقین نے آزادانہ طور پر درج ذیل اتفاق کیا ہے:" } },
      { key: "term", kind: "clause", repeatOver: "terms", body: { en: "{{term}}", ur: "{{term}}" } },
      cl("cooperate", "Each party shall sign all documents and appear before any authority as needed to give effect to this settlement, including mutation and transfer of property.", "ہر فریق اس تصفیہ پر عمل درآمد کے لیے درکار تمام دستاویزات پر دستخط کرے گا اور کسی بھی اتھارٹی کے سامنے پیش ہوگا، بشمول انتقال اور جائیداد کی منتقلی۔"),
      cl("final", "This settlement is final and binding on the parties and their heirs, and no party shall raise any claim contrary to it.", "یہ تصفیہ فریقین اور ان کے ورثاء پر حتمی اور لازم ہے، اور کوئی فریق اس کے خلاف کوئی دعویٰ نہیں کرے گا۔"),
      cl("free", "Each party confirms that they have understood this agreement and signed it of their own free will, without pressure.", "ہر فریق تصدیق کرتا ہے کہ اس نے یہ معاہدہ سمجھ لیا ہے اور اپنی آزاد مرضی سے، بغیر دباؤ کے، دستخط کیا ہے۔"),
      { key: "psign", kind: "signature_block", repeatOver: "parties", body: { en: "______________________\n{{p_name}}\nCNIC: {{p_cnic}}", ur: "______________________\n{{p_name}}\nشناختی کارڈ: {{p_cnic}}" } },
      witnessClause,
    ],
  },
};

/* ---------------- Family undertaking ---------------- */
const familyUndertaking: LibraryTemplate = {
  docSlug: "family-undertaking", variantSlug: "standard",
  def: {
    documentName: bi("Undertaking", "اقرار نامہ"), variantName: bi("Family matters", "عائلی معاملات"),
    documentDescriptionEn: "A written undertaking in a family matter — e.g. to pay maintenance, allow meetings with children, or return dowry articles.",
    documentDescriptionUr: "عائلی معاملے میں تحریری اقرار — مثلاً نان و نفقہ ادا کرنا، بچوں سے ملاقات کی اجازت، یا جہیز کا سامان واپس کرنا۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG,
    legalBasis: "Contract Act, 1872; where given to a court, an undertaking may be enforceable through contempt/execution. Reviewing lawyer: confirm wording if it is to be filed in a Family Court.",
    formalities: { stampPaper: true, witnesses: 2, lawyerReview: true },
    sections: [{ key: "undertaker", title: bi("You", "آپ") }, { key: "beneficiary", title: bi("In favour of", "کس کے حق میں") },
      { key: "items", title: bi("What you undertake", "آپ کا اقرار"), repeat: { min: 1, max: 10, itemLabel: bi("Undertaking", "اقرار") } }, witnessSection(), executionSection],
    fields: [
      ...person("undertaker", "undertaker"),
      { key: "beneficiary", section: "beneficiary", type: "text", required: true, label: bi("Name", "نام") },
      { key: "beneficiary_relation", section: "beneficiary", type: "text", required: true, label: bi("Their relation to you", "آپ سے رشتہ") },
      { key: "item", section: "items", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("I undertake that…", "میں اقرار کرتا/کرتی ہوں کہ…") },
      ...witnessFields, ...executionFields(),
    ],
    clauses: [
      { key: "title", kind: "title", body: { en: "UNDERTAKING", ur: "اقرار نامہ" } },
      { key: "pre", kind: "preamble", numbered: false, body: {
        en: `I, ${describe("undertaker").en}, hereby undertake as follows in favour of {{beneficiary}}, my {{beneficiary_relation}}:`,
        ur: `میں، ${describe("undertaker").ur}، بذریعہ ہذا {{beneficiary}}، جو میرے/میری {{beneficiary_relation}} ہیں، کے حق میں درج ذیل اقرار کرتا/کرتی ہوں:` } },
      { key: "item", kind: "clause", repeatOver: "items", body: { en: "That {{item}}", ur: "یہ کہ {{item}}" } },
      cl("breach", "That if I fail to honour this undertaking, {{beneficiary}} may take legal action against me, and this undertaking may be produced as evidence.", "یہ کہ اگر میں اس اقرار کی پاسداری نہ کروں تو {{beneficiary}} میرے خلاف قانونی کارروائی کر سکتے ہیں، اور یہ اقرار نامہ بطور ثبوت پیش کیا جا سکے گا۔"),
      { key: "sign", kind: "signature_block", body: { en: "Signed at {{city}}, {{province}} on {{execution_date|date}}.\n\n______________________\n{{undertaker_name}}\nCNIC: {{undertaker_cnic}}", ur: "مقام {{city}}، {{province}}، بتاریخ {{execution_date|date}} دستخط کیے گئے۔\n\n______________________\n{{undertaker_name}}\nشناختی کارڈ: {{undertaker_cnic}}" } },
      witnessClause,
    ],
  },
};

export const FAMILY: LibraryTemplate[] = [divorceNotice, giftDeclaration, settlement, familyUndertaking];
