/**
 * Court applications, suits and petitions.
 *
 * Every court/judge has its own practice on format, court fee, annexures and
 * whether a supporting affidavit is required. These drafts follow the common
 * structure used in Pakistani subordinate courts (heading, title, "Respectfully
 * Sheweth", numbered paragraphs, prayer, verification). Provisions offered in
 * the "filed under" selector are the commonly used ones; the user's lawyer
 * must confirm the correct provision, forum and limitation before filing.
 */
import type { ClauseDef, FieldDef, FieldOption, SectionDef } from "@/lib/engine";
import { amount, bi, cl, rs, SEED_TAG, type LibraryTemplate } from "./common";

const COURT_BASIS =
  "Code of Civil Procedure, 1908 (Order VI Rule 15 verification; Order VII plaint; s. 151 inherent powers); Code of Criminal Procedure, 1898; Court Fees Act, 1870 and Suits Valuation Act, 1887 (valuation and court fee for suits); Limitation Act, 1908; applicable High Court Rules and Orders. Reviewing lawyer: confirm the correct provision, forum, court fee, annexures and limitation before filing.";

const SIDES: FieldOption[] = [
  { value: "plaintiff", label: bi("Plaintiff", "مدعی") }, { value: "defendant", label: bi("Defendant", "مدعا علیہ") },
  { value: "petitioner", label: bi("Petitioner", "درخواست گزار") }, { value: "respondent", label: bi("Respondent", "مسئول علیہ") },
  { value: "complainant", label: bi("Complainant", "مستغیث") }, { value: "accused", label: bi("Accused", "ملزم") },
];

const opt = (value: string, en: string, ur: string): FieldOption => ({ value, label: bi(en, ur) });

type CourtDoc = {
  slug: string; name: { en: string; ur: string }; desc: [string, string];
  title: { en: string; ur: string };
  /** "Filed under" choices (shown as a select) — omit for no statutory heading. */
  provisions?: FieldOption[];
  /** Pending case (applications) or a new filing (suits/petitions). */
  mode: "pending" | "new";
  newCase?: { firstLabel: [string, string]; secondLabel: [string, string] };
  sections?: SectionDef[]; fields: FieldDef[]; facts: ClauseDef[];
  groundsLabel?: [string, string]; minGrounds?: number;
  prayer: { en: string; ur: string }; affidavit?: boolean; basisExtra?: string;
  formalities?: Record<string, boolean | number>;
};

function court(o: CourtDoc): LibraryTemplate {
  const isNew = o.mode === "new";
  const sections: SectionDef[] = [
    { key: "court", title: bi("Court and case", "عدالت اور مقدمہ") },
    { key: "applicant", title: bi("You (the applicant)", "آپ (درخواست گزار)") },
    ...(o.sections ?? [{ key: "facts", title: bi("Facts", "حقائق") }]),
    { key: "grounds", title: bi(o.groundsLabel?.[0] ?? "Grounds", o.groundsLabel?.[1] ?? "وجوہات"),
      description: bi("Write each ground as a separate paragraph.", "ہر وجہ الگ پیرا میں لکھیں۔"),
      repeat: { min: o.minGrounds ?? 1, max: 15, itemLabel: bi("Paragraph", "پیرا") } },
    { key: "execution", title: bi("Signing", "دستخط") },
  ];
  const fields: FieldDef[] = [
    { key: "court_name", section: "court", type: "text", required: true, label: bi("Court", "عدالت"), placeholder: "e.g. Civil Judge 1st Class / Sessions Judge / Judge Family Court" },
    { key: "court_city", section: "court", type: "text", required: true, label: bi("City", "شہر") },
    ...(o.provisions ? [{ key: "provision", section: "court", type: "select" as const, required: true, label: bi("Filed under", "زیرِ دفعہ / حکم"), options: o.provisions,
      help: bi("Commonly used provision — your lawyer should confirm it.", "عام طور پر استعمال ہونے والی شق — اپنے وکیل سے تصدیق کروائیں۔") }] : []),
    ...(isNew ? [
      { key: "first_party", section: "court", type: "textarea" as const, required: true, label: bi(o.newCase!.firstLabel[0], o.newCase!.firstLabel[1]), placeholder: "Name, son/daughter/wife of …, resident of …" },
      { key: "second_party", section: "court", type: "textarea" as const, required: true, label: bi(o.newCase!.secondLabel[0], o.newCase!.secondLabel[1]), placeholder: "Name, son/daughter/wife of …, resident of …" },
    ] : [
      { key: "case_first", section: "court", type: "text" as const, required: true, label: bi("Case title — first party", "عنوانِ مقدمہ — فریقِ اول"), placeholder: "e.g. Ahmed Raza" },
      { key: "case_second", section: "court", type: "text" as const, required: true, label: bi("Case title — second party", "عنوانِ مقدمہ — فریقِ دوم"), placeholder: "e.g. Kamran Iqbal" },
      { key: "case_number", section: "court", type: "text" as const, required: true, label: bi("Case number", "مقدمہ نمبر"), placeholder: "e.g. Civil Suit No. 123/2026 / FIR No. 456/2026" },
      { key: "next_date", section: "court", type: "date" as const, label: bi("Next date of hearing (optional)", "آئندہ تاریخِ سماعت (اختیاری)") },
      { key: "applicant_side", section: "applicant", type: "select" as const, required: true, label: bi("You are the", "آپ مقدمے میں"), options: SIDES },
    ]),
    { key: "applicant_name", section: "applicant", type: "text", required: true, label: bi("Your full name", "آپ کا پورا نام") },
    { key: "advocate_name", section: "applicant", type: "text", label: bi("Advocate's name (optional)", "وکیل کا نام (اختیاری)") },
    ...o.fields,
    { key: "ground", section: "grounds", type: "textarea", required: true, validation: { minLength: 10, maxLength: 2000 }, label: bi("Paragraph", "پیرا") },
    { key: "city", section: "execution", type: "text", required: true, label: bi("City", "شہر") },
    { key: "execution_date", section: "execution", type: "date", required: true, validation: { notFuture: true }, label: bi("Date", "تاریخ") },
  ];
  const clauses: ClauseDef[] = [
    { key: "court", kind: "heading", numbered: false, body: { en: "IN THE COURT OF {{court_name}}, {{court_city}}", ur: "بعدالت جناب {{court_name}}، {{court_city}}" } },
    isNew
      ? { key: "case", kind: "heading", numbered: false, body: { en: "{{first_party}}\n\nVERSUS\n\n{{second_party}}", ur: "{{first_party}}\n\nبنام\n\n{{second_party}}" } }
      : { key: "case", kind: "heading", numbered: false, body: {
          en: "{{case_first}}  versus  {{case_second}}\n{{case_number}}", ur: "{{case_first}}  بنام  {{case_second}}\n{{case_number}}" } },
    ...(!isNew ? [{ key: "next", kind: "recital" as const, numbered: false, includeWhen: { field: "next_date", op: "truthy" as const }, body: {
      en: "Next date of hearing: {{next_date|date}}", ur: "آئندہ تاریخِ سماعت: {{next_date|date}}" } }] : []),
    { key: "title", kind: "title", body: { en: o.title.en, ur: o.title.ur } },
    ...(o.provisions ? [{ key: "under", kind: "heading" as const, numbered: false, body: { en: "(under {{provision}})", ur: "(زیرِ {{provision}})" } }] : []),
    { key: "sheweth", kind: "recital", numbered: false, body: { en: "Respectfully Sheweth:", ur: "جناب عالی!\nگزارش ہے کہ:" } },
    ...o.facts,
    { key: "ground", kind: "clause", repeatOver: "grounds", body: { en: "That {{ground}}", ur: "یہ کہ {{ground}}" } },
    { key: "prayer", kind: "recital", numbered: false, body: {
      en: `PRAYER\n\nIt is, therefore, most respectfully prayed that ${o.prayer.en}\n\nAny other relief which this Honourable Court deems just and proper may also be granted.`,
      ur: `استدعا\n\nلہٰذا نہایت ادب سے استدعا ہے کہ ${o.prayer.ur}\n\nاس کے علاوہ کوئی بھی دادرسی جو معزز عدالت مناسب سمجھے، عطا فرمائی جائے۔` } },
    { key: "sign_adv", kind: "signature_block", includeWhen: { field: "advocate_name", op: "truthy" }, body: {
      en: "______________________\n{{applicant_name}}\nApplicant\n\nThrough\n\n______________________\n{{advocate_name}}\nAdvocate", ur: "______________________\n{{applicant_name}}\nسائل\n\nبذریعہ\n\n______________________\n{{advocate_name}}\nایڈووکیٹ" } },
    { key: "sign_self", kind: "signature_block", includeWhen: { field: "advocate_name", op: "falsy" }, body: {
      en: "______________________\n{{applicant_name}}\nApplicant", ur: "______________________\n{{applicant_name}}\nسائل" } },
    { key: "place_date", kind: "recital", numbered: false, body: { en: "Dated: {{execution_date|date}}, {{city}}", ur: "مورخہ: {{execution_date|date}}، {{city}}" } },
    ...(o.affidavit ? [{ key: "verification", kind: "recital" as const, numbered: false, body: {
      en: "VERIFICATION\n\nVerified on oath at {{city}} on {{execution_date|date}} that the contents of paragraphs above are true and correct to the best of my knowledge and belief and nothing has been concealed. (A supporting affidavit is attached.)\n\n______________________\nDEPONENT / APPLICANT",
      ur: "تصدیق\n\nحلفاً تصدیق کی جاتی ہے بمقام {{city}} بتاریخ {{execution_date|date}} کہ مندرجہ بالا پیراگراف کے مندرجات میرے بہترین علم و یقین کے مطابق درست ہیں اور کچھ پوشیدہ نہیں رکھا گیا۔ (بیانِ حلفی منسلک ہے۔)\n\n______________________\nحلف کنندہ / سائل" } }] : []),
  ];
  return { docSlug: o.slug, variantSlug: "standard", def: {
    documentName: bi(o.name.en, o.name.ur), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: o.desc[0], documentDescriptionUr: o.desc[1],
    languages: ["en", "ur"], changeNotes: SEED_TAG, legalBasis: COURT_BASIS + (o.basisExtra ? ` ${o.basisExtra}` : ""),
    formalities: { courtFiling: true, lawyerReview: true, ...(o.affidavit ? { attestation: true, stampPaper: true } : {}), ...(o.formalities ?? {}) },
    sections, fields, clauses,
  } };
}

/* ============================ Applications in pending cases ============================ */

const adjournment = court({
  slug: "application-adjournment", mode: "pending",
  name: { en: "Application for Adjournment", ur: "درخواست برائے التوا" },
  desc: ["Ask the court to postpone a hearing for a genuine reason (illness, advocate's engagement elsewhere, etc.).", "کسی معقول وجہ (بیماری، وکیل کی دوسری عدالت میں مصروفیت وغیرہ) سے سماعت ملتوی کرنے کی درخواست۔"],
  title: { en: "APPLICATION FOR ADJOURNMENT", ur: "درخواست برائے التوائے سماعت" },
  provisions: [opt("civil", "Order XVII Rule 1 read with Section 151 CPC", "آرڈر XVII رول 1 مع دفعہ 151 ضابطہ دیوانی"), opt("criminal", "Section 344 CrPC", "دفعہ 344 ضابطہ فوجداری")],
  fields: [
    { key: "reason", section: "facts", type: "select", required: true, label: bi("Reason", "وجہ"), options: [
      opt("illness", "the applicant is ill and unable to attend", "سائل بیمار ہے اور حاضر ہونے سے قاصر ہے"),
      opt("advocate", "the applicant's counsel is engaged before another court", "سائل کا وکیل دوسری عدالت میں مصروف ہے"),
      opt("documents", "necessary documents / witnesses could not be arranged", "ضروری دستاویزات / گواہان کا انتظام نہیں ہو سکا"),
      opt("settlement", "the parties are negotiating a settlement", "فریقین کے درمیان مصالحت کی بات چیت جاری ہے"),
      opt("other", "of the reason stated below", "ذیل میں بیان کردہ وجہ"),
    ] },
    { key: "reason_details", section: "facts", type: "textarea", required: true, label: bi("Details of the reason", "وجہ کی تفصیل") },
    { key: "hearing_date", section: "facts", type: "date", required: true, label: bi("Hearing date to be adjourned", "ملتوی کی جانے والی تاریخِ سماعت") },
  ],
  facts: [
    cl("fixed", "That the above case is fixed for hearing on {{hearing_date|date}}.", "یہ کہ مندرجہ بالا مقدمہ {{hearing_date|date}} کو سماعت کے لیے مقرر ہے۔"),
    cl("reason", "That the applicant seeks an adjournment because {{reason}}: {{reason_details}}", "یہ کہ سائل التوا کا خواستگار ہے کیونکہ {{reason}}: {{reason_details}}"),
    cl("bona", "That the adjournment is sought in good faith and not to delay the proceedings, and no prejudice will be caused to the other side.", "یہ کہ التوا نیک نیتی سے طلب کیا جا رہا ہے نہ کہ کارروائی میں تاخیر کے لیے، اور اس سے فریقِ مخالف کو کوئی نقصان نہیں ہوگا۔"),
  ],
  minGrounds: 0,
  prayer: { en: "the hearing fixed for {{hearing_date|date}} may kindly be adjourned to a date convenient to this Honourable Court.", ur: "{{hearing_date|date}} کی مقررہ سماعت کو معزز عدالت کی سہولت کی کسی تاریخ تک ملتوی فرمایا جائے۔" },
});

const certifiedCopies = court({
  slug: "application-certified-copies", mode: "pending",
  name: { en: "Application for Certified Copies", ur: "درخواست برائے مصدقہ نقول" },
  desc: ["Ask the court's copying branch for certified copies of orders, judgments or documents on the record.", "ریکارڈ پر موجود احکامات، فیصلوں یا دستاویزات کی مصدقہ نقول کے لیے کاپی برانچ میں درخواست۔"],
  title: { en: "APPLICATION FOR SUPPLY OF CERTIFIED COPIES", ur: "درخواست برائے حصول مصدقہ نقول" },
  fields: [
    { key: "documents", section: "facts", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("Documents required (with dates)", "مطلوبہ دستاویزات (تاریخوں سمیت)"), placeholder: "e.g. order dated 12-11-2026; judgment and decree dated 01-10-2026" },
    { key: "purpose", section: "facts", type: "text", required: true, label: bi("Purpose", "مقصد"), placeholder: "e.g. filing an appeal" },
    { key: "urgent", section: "facts", type: "checkbox", label: bi("Urgent copies required", "فوری نقول درکار ہیں") },
  ],
  facts: [
    cl("need", "That the applicant requires certified copies of the following for the purpose of {{purpose}}: {{documents}}", "یہ کہ سائل کو {{purpose}} کی غرض سے درج ذیل کی مصدقہ نقول درکار ہیں: {{documents}}"),
    cl("urgent", "That the copies are required urgently, and the applicant is ready to pay the urgent copying fee.", "یہ کہ نقول فوری درکار ہیں، اور سائل فوری نقل کی فیس ادا کرنے کو تیار ہے۔", { field: "urgent", op: "truthy" }),
    cl("fee", "That the applicant undertakes to pay the prescribed copying fee and charges.", "یہ کہ سائل مقررہ نقل فیس اور اخراجات ادا کرنے کا اقرار کرتا ہے۔"),
  ],
  minGrounds: 0,
  prayer: { en: "certified copies of the above documents may kindly be supplied to the applicant.", ur: "مذکورہ دستاویزات کی مصدقہ نقول سائل کو فراہم کی جائیں۔" },
});

const restoration = court({
  slug: "application-restoration", mode: "pending", affidavit: true,
  name: { en: "Application for Restoration of Case", ur: "درخواست برائے بحالیٔ مقدمہ" },
  desc: ["Ask the court to restore a case dismissed for non-appearance, or to set aside an ex parte decree.", "عدم پیروی پر خارج ہونے والے مقدمے کی بحالی یا یکطرفہ ڈگری منسوخ کرنے کی درخواست۔"],
  title: { en: "APPLICATION FOR RESTORATION / SETTING ASIDE", ur: "درخواست برائے بحالی / منسوخیٔ حکم" },
  provisions: [opt("o9r9", "Order IX Rule 9 read with Section 151 CPC (suit dismissed for default)", "آرڈر IX رول 9 مع دفعہ 151 ضابطہ دیوانی (عدم پیروی پر اخراج)"),
    opt("o9r13", "Order IX Rule 13 CPC (setting aside ex parte decree)", "آرڈر IX رول 13 ضابطہ دیوانی (یکطرفہ ڈگری کی منسوخی)")],
  fields: [
    { key: "order_date", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of the dismissal / ex parte order", "اخراج / یکطرفہ حکم کی تاریخ") },
    { key: "absence_reason", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Why you / your counsel could not appear", "آپ / آپ کا وکیل کیوں پیش نہ ہو سکا") },
    { key: "learned_on", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("When you learned of the order", "آپ کو حکم کا علم کب ہوا") },
  ],
  facts: [
    cl("order", "That on {{order_date|date}} the above case was dismissed / proceeded ex parte against the applicant in the absence of the applicant.", "یہ کہ {{order_date|date}} کو سائل کی غیر حاضری میں مندرجہ بالا مقدمہ خارج / سائل کے خلاف یکطرفہ کارروائی کی گئی۔"),
    cl("cause", "That the absence was neither intentional nor deliberate but due to sufficient cause, namely: {{absence_reason}}", "یہ کہ غیر حاضری نہ دانستہ تھی نہ ارادی بلکہ معقول وجہ سے تھی، یعنی: {{absence_reason}}"),
    cl("time", "That the applicant came to know of the order on {{learned_on|date}} and has filed this application without delay and within time.", "یہ کہ سائل کو {{learned_on|date}} کو حکم کا علم ہوا اور اس نے بلا تاخیر اور مقررہ مدت کے اندر یہ درخواست دائر کی ہے۔"),
    cl("merits", "That the applicant has a good case on merits and will suffer irreparable loss if the case is not decided on merits.", "یہ کہ سائل کا مقدمہ میرٹ پر مضبوط ہے اور اگر فیصلہ میرٹ پر نہ ہوا تو اسے ناقابلِ تلافی نقصان ہوگا۔"),
  ],
  minGrounds: 0,
  prayer: { en: "the order dated {{order_date|date}} may kindly be set aside and the case restored to its original number, to be decided on merits.", ur: "حکم مورخہ {{order_date|date}} منسوخ فرما کر مقدمہ اپنے اصل نمبر پر بحال کیا جائے تاکہ اس کا فیصلہ میرٹ پر ہو۔" },
  basisExtra: "Limitation Act, 1908, First Schedule — applications to restore a suit dismissed for default / set aside an ex parte decree are generally subject to a 30-day period (confirm article and computation).",
});

const exemption = court({
  slug: "application-exemption-appearance", mode: "pending", affidavit: true,
  name: { en: "Application for Exemption from Personal Appearance", ur: "درخواست برائے استثنا از حاضری" },
  desc: ["Ask to be excused from attending in person (for one hearing or generally), being represented through counsel.", "ذاتی حاضری سے استثنا کی درخواست (ایک سماعت یا عمومی)، وکیل کے ذریعے نمائندگی کے ساتھ۔"],
  title: { en: "APPLICATION FOR EXEMPTION FROM PERSONAL APPEARANCE", ur: "درخواست برائے استثنا از حاضری" },
  provisions: [opt("criminal", "Section 540-A CrPC", "دفعہ 540-A ضابطہ فوجداری"), opt("civil", "Section 151 CPC", "دفعہ 151 ضابطہ دیوانی")],
  fields: [
    { key: "scope", section: "facts", type: "radio", required: true, label: bi("Exemption for", "استثنا"), options: [
      opt("today", "today's hearing only", "صرف آج کی سماعت کے لیے"), opt("permanent", "all hearings until further orders", "تاحکمِ ثانی تمام سماعتوں کے لیے") ] },
    { key: "reason", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Why you cannot attend", "آپ حاضر کیوں نہیں ہو سکتے") },
  ],
  facts: [
    cl("reason", "That the applicant is unable to appear in person for the following reason: {{reason}}", "یہ کہ سائل درج ذیل وجہ سے ذاتی طور پر حاضر ہونے سے قاصر ہے: {{reason}}"),
    cl("rep", "That the applicant is duly represented by counsel and undertakes to appear whenever specifically directed by this Honourable Court, and shall not dispute identity.", "یہ کہ سائل کی وکیل کے ذریعے باقاعدہ نمائندگی موجود ہے اور وہ معزز عدالت کے خصوصی حکم پر حاضر ہونے کا اقرار کرتا ہے، اور شناخت پر اعتراض نہیں کرے گا۔"),
  ],
  minGrounds: 0,
  prayer: { en: "the applicant may kindly be exempted from personal appearance for {{scope}}.", ur: "سائل کو {{scope}} ذاتی حاضری سے مستثنیٰ قرار دیا جائے۔" },
});

const witnesses = court({
  slug: "application-summoning-witnesses", mode: "pending",
  name: { en: "Application for Summoning Witnesses", ur: "درخواست برائے طلبیٔ گواہان" },
  desc: ["Ask the court to summon your witnesses to give evidence.", "اپنے گواہان کو شہادت کے لیے طلب کرنے کی درخواست۔"],
  title: { en: "APPLICATION FOR SUMMONING OF WITNESSES", ur: "درخواست برائے طلبیٔ گواہان" },
  provisions: [opt("civil", "Order XVI Rule 1 CPC", "آرڈر XVI رول 1 ضابطہ دیوانی"), opt("criminal", "Section 540 CrPC", "دفعہ 540 ضابطہ فوجداری")],
  sections: [{ key: "facts", title: bi("Witnesses", "گواہان"), repeat: { min: 1, max: 20, itemLabel: bi("Witness", "گواہ") } }],
  fields: [
    { key: "w_name", section: "facts", type: "text", required: true, label: bi("Witness name and parentage", "گواہ کا نام و ولدیت") },
    { key: "w_address", section: "facts", type: "text", required: true, label: bi("Address", "پتہ") },
    { key: "w_purpose", section: "facts", type: "text", required: true, label: bi("Will prove", "کیا ثابت کرے گا"), placeholder: "e.g. execution of the agreement dated 1-3-2026" },
  ],
  facts: [
    cl("stage", "That the case is at the stage of evidence, and the following witnesses are necessary for the just decision of the case:", "یہ کہ مقدمہ شہادت کے مرحلے پر ہے، اور مقدمے کے منصفانہ فیصلے کے لیے درج ذیل گواہان ضروری ہیں:"),
    { key: "w", kind: "note", repeatOver: "facts", body: { en: "    {{$index}}. {{w_name}}, {{w_address}} — to prove {{w_purpose}}", ur: "    {{$index}}۔ {{w_name}}، {{w_address}} — {{w_purpose}} ثابت کرنے کے لیے" } },
    cl("diet", "That the applicant is ready to deposit the diet money / process fee as directed.", "یہ کہ سائل حسبِ حکم خرچۂ گواہان / پراسس فیس جمع کرانے کو تیار ہے۔"),
  ],
  minGrounds: 0,
  prayer: { en: "the above witnesses may kindly be summoned for the next date of hearing.", ur: "مندرجہ بالا گواہان کو آئندہ تاریخِ سماعت پر طلب کیا جائے۔" },
});

const production = court({
  slug: "application-production-documents", mode: "pending",
  name: { en: "Application for Production of Documents", ur: "درخواست برائے پیشیٔ دستاویزات" },
  desc: ["Ask the court to direct the other side, an office or a bank to produce documents relevant to the case.", "فریقِ مخالف، کسی دفتر یا بینک کو متعلقہ دستاویزات پیش کرنے کا حکم دینے کی درخواست۔"],
  title: { en: "APPLICATION FOR PRODUCTION OF DOCUMENTS", ur: "درخواست برائے پیشیٔ دستاویزات" },
  provisions: [opt("civil", "Order XI Rule 14 read with Section 30 CPC", "آرڈر XI رول 14 مع دفعہ 30 ضابطہ دیوانی"), opt("criminal", "Section 94 CrPC", "دفعہ 94 ضابطہ فوجداری")],
  fields: [
    { key: "documents", section: "facts", type: "textarea", required: true, label: bi("Documents to be produced", "پیش کی جانے والی دستاویزات") },
    { key: "holder", section: "facts", type: "text", required: true, label: bi("In whose possession", "کس کے قبضے میں"), placeholder: "e.g. the defendant / Manager, HBL Model Town branch" },
    { key: "relevance", section: "facts", type: "textarea", required: true, label: bi("Why they are relevant", "یہ کیوں متعلقہ ہیں") },
  ],
  facts: [
    cl("docs", "That the following documents are in the possession of {{holder}}: {{documents}}", "یہ کہ درج ذیل دستاویزات {{holder}} کے قبضے میں ہیں: {{documents}}"),
    cl("rel", "That these documents are relevant and necessary for the just decision of the case: {{relevance}}", "یہ کہ یہ دستاویزات مقدمے کے منصفانہ فیصلے کے لیے متعلقہ اور ضروری ہیں: {{relevance}}"),
  ],
  minGrounds: 0,
  prayer: { en: "{{holder}} may kindly be directed to produce the above documents before this Honourable Court.", ur: "{{holder}} کو مندرجہ بالا دستاویزات معزز عدالت میں پیش کرنے کا حکم دیا جائے۔" },
});

const extension = court({
  slug: "application-extension-time", mode: "pending",
  name: { en: "Application for Extension of Time", ur: "درخواست برائے توسیعِ مدت" },
  desc: ["Ask for more time to do something the court ordered (file a reply, deposit money, produce documents).", "عدالت کے حکم کردہ کام (جواب جمع کرانا، رقم جمع کرانا، دستاویزات پیش کرنا) کے لیے مزید مہلت کی درخواست۔"],
  title: { en: "APPLICATION FOR EXTENSION OF TIME", ur: "درخواست برائے توسیعِ مدت" },
  provisions: [opt("s148", "Section 148 read with Section 151 CPC", "دفعہ 148 مع دفعہ 151 ضابطہ دیوانی")],
  fields: [
    { key: "act", section: "facts", type: "text", required: true, label: bi("What you were directed to do", "آپ کو کیا کرنے کا حکم تھا"), placeholder: "e.g. file the written statement" },
    { key: "order_date", section: "facts", type: "date", required: true, label: bi("Date of the order", "حکم کی تاریخ") },
    { key: "deadline", section: "facts", type: "date", required: true, label: bi("Deadline given", "دی گئی آخری تاریخ") },
    { key: "days_needed", section: "facts", type: "number", required: true, validation: { min: 1, max: 180 }, label: bi("Additional days requested", "مزید درکار دن") },
    { key: "reason", section: "facts", type: "textarea", required: true, label: bi("Reason", "وجہ") },
  ],
  facts: [
    cl("order", "That by order dated {{order_date|date}}, this Honourable Court directed the applicant to {{act}} by {{deadline|date}}.", "یہ کہ معزز عدالت نے حکم مورخہ {{order_date|date}} کے ذریعے سائل کو {{deadline|date}} تک {{act}} کی ہدایت کی۔"),
    cl("reason", "That despite best efforts the applicant could not do so within time because: {{reason}}", "یہ کہ بھرپور کوشش کے باوجود سائل مقررہ وقت میں ایسا نہ کر سکا کیونکہ: {{reason}}"),
  ],
  minGrounds: 0,
  prayer: { en: "the time to {{act}} may kindly be extended by {{days_needed}} days.", ur: "{{act}} کے لیے مدت میں {{days_needed}} دن کی توسیع فرمائی جائے۔" },
});

const transfer = court({
  slug: "application-transfer-case", mode: "pending", affidavit: true,
  name: { en: "Application for Transfer of Case", ur: "درخواست برائے منتقلیٔ مقدمہ" },
  desc: ["Ask the District/Sessions Judge (or High Court) to transfer your case to another court, for reasons such as apprehension of bias or convenience.", "ڈسٹرکٹ/سیشن جج (یا ہائی کورٹ) سے مقدمہ دوسری عدالت منتقل کرنے کی درخواست، مثلاً جانبداری کے خدشے یا سہولت کی بنا پر۔"],
  title: { en: "APPLICATION FOR TRANSFER OF CASE", ur: "درخواست برائے منتقلیٔ مقدمہ" },
  provisions: [opt("civil", "Section 24 CPC", "دفعہ 24 ضابطہ دیوانی"), opt("crim_sessions", "Section 528 CrPC (Sessions Judge)", "دفعہ 528 ضابطہ فوجداری (سیشن جج)"), opt("crim_hc", "Section 526 CrPC (High Court)", "دفعہ 526 ضابطہ فوجداری (ہائی کورٹ)")],
  fields: [
    { key: "pending_before", section: "facts", type: "text", required: true, label: bi("Case currently pending before", "مقدمہ فی الوقت کس عدالت میں زیرِ سماعت ہے") },
    { key: "transfer_to", section: "facts", type: "text", required: true, label: bi("Transfer to", "کس عدالت منتقل کیا جائے"), placeholder: "e.g. any other court of competent jurisdiction at Lahore" },
  ],
  facts: [
    cl("pending", "That the above case is pending before {{pending_before}}.", "یہ کہ مندرجہ بالا مقدمہ {{pending_before}} کی عدالت میں زیرِ سماعت ہے۔"),
  ],
  groundsLabel: ["Grounds for transfer", "منتقلی کی وجوہات"], minGrounds: 1,
  prayer: { en: "the above case may kindly be withdrawn from {{pending_before}} and transferred to {{transfer_to}}.", ur: "مندرجہ بالا مقدمہ {{pending_before}} سے واپس لے کر {{transfer_to}} میں منتقل کیا جائے۔" },
});

const stay = court({
  slug: "application-stay-order", mode: "pending", affidavit: true,
  name: { en: "Application for Stay Order", ur: "درخواست برائے حکمِ امتناعی" },
  desc: ["Ask the court for a temporary injunction (stay) to stop the other side from acting until the case is decided.", "مقدمے کے فیصلے تک فریقِ مخالف کو کسی عمل سے روکنے کے لیے عارضی حکمِ امتناعی کی درخواست۔"],
  title: { en: "APPLICATION FOR GRANT OF TEMPORARY INJUNCTION (STAY)", ur: "درخواست برائے اجرائے حکمِ امتناعی عارضی" },
  provisions: [opt("o39", "Order XXXIX Rules 1 & 2 read with Section 151 CPC", "آرڈر XXXIX رولز 1 و 2 مع دفعہ 151 ضابطہ دیوانی")],
  fields: [
    { key: "restrain", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("What the other side should be restrained from", "فریقِ مخالف کو کس عمل سے روکا جائے"), placeholder: "e.g. selling, alienating or changing the nature of the suit property" },
    { key: "prima_facie", section: "facts", type: "textarea", required: true, label: bi("Why you have a strong prima facie case", "آپ کا ابتدائی طور پر مضبوط مقدمہ کیوں ہے") },
    { key: "irreparable", section: "facts", type: "textarea", required: true, label: bi("What irreparable loss you will suffer", "آپ کو کیا ناقابلِ تلافی نقصان ہوگا") },
    { key: "balance", section: "facts", type: "textarea", required: true, label: bi("Why the balance of convenience favours you", "سہولت کا توازن آپ کے حق میں کیوں ہے") },
  ],
  facts: [
    cl("pf", "That the applicant has a strong prima facie case: {{prima_facie}}", "یہ کہ سائل کا ابتدائی طور پر مضبوط مقدمہ ہے: {{prima_facie}}"),
    cl("bc", "That the balance of convenience lies in favour of the applicant: {{balance}}", "یہ کہ سہولت کا توازن سائل کے حق میں ہے: {{balance}}"),
    cl("il", "That the applicant will suffer irreparable loss which cannot be compensated in money if the injunction is refused: {{irreparable}}", "یہ کہ حکمِ امتناعی نہ ملنے کی صورت میں سائل کو ایسا ناقابلِ تلافی نقصان ہوگا جس کی تلافی رقم سے ممکن نہیں: {{irreparable}}"),
  ],
  minGrounds: 0,
  prayer: { en: "the respondent(s) may kindly be restrained from {{restrain}} till the final disposal of the main case, and an ad-interim injunction to that effect may be granted.", ur: "مسئول علیہ/علیہم کو مرکزی مقدمے کے حتمی فیصلے تک {{restrain}} سے روکا جائے، اور اس ضمن میں عبوری حکمِ امتناعی جاری فرمایا جائے۔" },
});

const interim = court({
  slug: "application-interim-relief", mode: "pending", affidavit: true,
  name: { en: "Application for Interim Relief", ur: "درخواست برائے عبوری ریلیف" },
  desc: ["Ask the court for urgent temporary relief (other than a standard stay) while the case is pending.", "مقدمے کے دوران فوری عارضی دادرسی (عام حکمِ امتناعی کے علاوہ) کی درخواست۔"],
  title: { en: "APPLICATION FOR INTERIM RELIEF", ur: "درخواست برائے عبوری دادرسی" },
  provisions: [opt("s151", "Section 151 CPC", "دفعہ 151 ضابطہ دیوانی"), opt("o39", "Order XXXIX Rules 1 & 2 read with Section 151 CPC", "آرڈر XXXIX رولز 1 و 2 مع دفعہ 151 ضابطہ دیوانی"), opt("o40", "Order XL Rule 1 CPC (appointment of receiver)", "آرڈر XL رول 1 ضابطہ دیوانی (تقررِ ریسیور)")],
  fields: [
    { key: "relief", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Interim relief sought", "مطلوبہ عبوری دادرسی") },
    { key: "urgency", section: "facts", type: "textarea", required: true, label: bi("Why it is urgent", "فوری ضرورت کیوں ہے") },
  ],
  facts: [
    cl("urg", "That the matter is urgent for the following reasons: {{urgency}}", "یہ کہ معاملہ درج ذیل وجوہات کی بنا پر فوری نوعیت کا ہے: {{urgency}}"),
    cl("triad", "That the applicant has a prima facie case, the balance of convenience lies in the applicant's favour, and irreparable loss will be caused if relief is refused.", "یہ کہ سائل کا ابتدائی طور پر مضبوط مقدمہ ہے، سہولت کا توازن اس کے حق میں ہے، اور دادرسی نہ ملنے کی صورت میں ناقابلِ تلافی نقصان ہوگا۔"),
  ],
  prayer: { en: "pending final disposal of the main case, the following interim relief may kindly be granted: {{relief}}", ur: "مرکزی مقدمے کے حتمی فیصلے تک درج ذیل عبوری دادرسی عطا فرمائی جائے: {{relief}}" },
});

/* ============================ Suits and petitions ============================ */

const civilSuit = court({
  slug: "civil-suit", mode: "new",
  name: { en: "Civil Suit Draft", ur: "دیوانی دعویٰ کا مسودہ" },
  desc: ["Draft a plaint for a civil suit (declaration, injunction, possession, etc.) for your lawyer to finalise and file.", "دیوانی دعوے (استقرارِ حق، حکمِ امتناعی، قبضہ وغیرہ) کی عرضی کا مسودہ، جسے آپ کا وکیل حتمی شکل دے کر دائر کرے۔"],
  title: { en: "SUIT FOR {{suit_type}}", ur: "دعویٰ برائے {{suit_type}}" },
  newCase: { firstLabel: ["Plaintiff (name, parentage, address)", "مدعی (نام، ولدیت، پتہ)"], secondLabel: ["Defendant(s) (name, parentage, address)", "مدعا علیہ/علیہم (نام، ولدیت، پتہ)"] },
  fields: [
    { key: "suit_type", section: "facts", type: "select", required: true, label: bi("Type of suit", "دعوے کی نوعیت"), options: [
      opt("DECLARATION", "DECLARATION", "استقرارِ حق"), opt("DECLARATION AND PERMANENT INJUNCTION", "DECLARATION AND PERMANENT INJUNCTION", "استقرارِ حق و حکمِ امتناعی دوامی"),
      opt("POSSESSION", "POSSESSION", "حصولِ قبضہ"), opt("SPECIFIC PERFORMANCE", "SPECIFIC PERFORMANCE", "تعمیلِ معاہدہ"),
      opt("PERMANENT INJUNCTION", "PERMANENT INJUNCTION", "حکمِ امتناعی دوامی"), opt("DAMAGES", "DAMAGES", "ہرجانہ") ] },
    { key: "cause_date", section: "facts", type: "text", required: true, label: bi("When the cause of action arose", "وجۂ دعویٰ کب پیدا ہوئی"), placeholder: "e.g. on 10-09-2026 and continues" },
    { key: "cause_place", section: "facts", type: "text", required: true, label: bi("Where it arose / property situated", "وجۂ دعویٰ کہاں پیدا ہوئی / جائیداد کہاں واقع ہے") },
    amount("valuation", "facts", bi("Valuation for court fee and jurisdiction (PKR)", "مالیت برائے کورٹ فیس و اختیارِ سماعت (روپے)")),
    { key: "reliefs", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Reliefs claimed", "مطلوبہ دادرسی"), placeholder: "a) a decree declaring that …\nb) a decree of permanent injunction restraining …" },
  ],
  groundsLabel: ["Facts of the case (one paragraph each)", "مقدمے کے حقائق (ہر پیرا الگ)"], minGrounds: 2,
  facts: [],
  prayer: { en: "a decree may kindly be passed in favour of the plaintiff and against the defendant(s) as follows:\n{{reliefs}}\nwith costs of the suit.", ur: "مدعی کے حق میں اور مدعا علیہ/علیہم کے خلاف درج ذیل ڈگری صادر فرمائی جائے:\n{{reliefs}}\nمع خرچۂ مقدمہ۔" },
  affidavit: true,
  basisExtra: "Specific Relief Act, 1877 (s. 42 declaration; ss. 52–57 injunctions; ss. 8–9 possession; ss. 12 onwards specific performance).",
});
// Plaint paragraphs about cause of action, jurisdiction and valuation are inserted after the user's facts.
civilSuit.def.clauses.splice(civilSuit.def.clauses.findIndex((c) => c.key === "prayer"), 0,
  cl("cause", "That the cause of action arose {{cause_date}} at {{cause_place}}.", "یہ کہ وجۂ دعویٰ {{cause_date}} کو بمقام {{cause_place}} پیدا ہوئی۔"),
  cl("juris", "That the parties reside / the property is situated / the cause of action arose within the territorial jurisdiction of this Honourable Court, which therefore has jurisdiction to try this suit.", "یہ کہ فریقین کی رہائش / جائیداد / وجۂ دعویٰ اس معزز عدالت کے علاقائی دائرہ اختیار میں ہے، لہٰذا اسے اس دعوے کی سماعت کا اختیار حاصل ہے۔"),
  cl("value", `That the value of the suit for the purposes of court fee and jurisdiction is ${rs("valuation").en}, and the requisite court fee has been affixed.`, `یہ کہ برائے کورٹ فیس و اختیارِ سماعت دعوے کی مالیت ${rs("valuation").ur} ہے اور مطلوبہ کورٹ فیس ادا کر دی گئی ہے۔`),
);

const recoverySuit = court({
  slug: "recovery-suit", mode: "new", affidavit: true,
  name: { en: "Recovery Suit", ur: "دعویٰ برائے وصولی" },
  desc: ["Draft a plaint to recover money owed — including a summary suit on a cheque or promissory note.", "واجب الادا رقم کی وصولی کے دعوے کا مسودہ — بشمول چیک یا پرامسری نوٹ پر سمری دعویٰ۔"],
  title: { en: "SUIT FOR RECOVERY OF RS. {{amount_claimed|amount}}/-", ur: "دعویٰ برائے وصولی مبلغ {{amount_claimed|amount}}/- روپے" },
  provisions: [opt("o37", "Order XXXVII CPC (summary suit on negotiable instrument)", "آرڈر XXXVII ضابطہ دیوانی (قابلِ بیع دستاویز پر سمری دعویٰ)"), opt("ordinary", "Section 9 CPC (ordinary suit for recovery)", "دفعہ 9 ضابطہ دیوانی (عام دعویٰ وصولی)")],
  newCase: { firstLabel: ["Plaintiff (name, parentage, address)", "مدعی (نام، ولدیت، پتہ)"], secondLabel: ["Defendant (name, parentage, address)", "مدعا علیہ (نام، ولدیت، پتہ)"] },
  fields: [
    amount("amount_claimed", "facts", bi("Amount claimed (PKR)", "مطلوبہ رقم (روپے)")),
    { key: "instrument", section: "facts", type: "text", label: bi("Cheque / pronote details (for a summary suit)", "چیک / پرامسری نوٹ کی تفصیل (سمری دعوے کے لیے)"),
      showWhen: { field: "provision", op: "eq", value: "o37" }, requiredWhen: { field: "provision", op: "eq", value: "o37" } },
    { key: "cause_date", section: "facts", type: "text", required: true, label: bi("When the cause of action arose", "وجۂ دعویٰ کب پیدا ہوئی") },
    { key: "cause_place", section: "facts", type: "text", required: true, label: bi("Where it arose", "وجۂ دعویٰ کہاں پیدا ہوئی") },
  ],
  groundsLabel: ["Facts (how the money became due, demands made)", "حقائق (رقم کیسے واجب ہوئی، کیے گئے مطالبات)"], minGrounds: 2,
  facts: [
    cl("inst", "That the suit is based on {{instrument}}, which was dishonoured / not paid.", "یہ کہ دعویٰ {{instrument}} پر مبنی ہے، جو باؤنس / غیر ادا شدہ رہا۔", { field: "provision", op: "eq", value: "o37" }),
    cl("o37_note", "THIS IS A SUIT UNDER ORDER XXXVII OF THE CODE OF CIVIL PROCEDURE, 1908. NO RELIEF OUTSIDE THE SCOPE OF THAT ORDER IS CLAIMED.", "یہ دعویٰ ضابطہ دیوانی 1908 کے آرڈر XXXVII کے تحت ہے۔ اس آرڈر کے دائرے سے باہر کوئی دادرسی طلب نہیں کی گئی۔", { field: "provision", op: "eq", value: "o37" }),
  ],
  prayer: { en: `a decree for recovery of ${rs("amount_claimed").en} may kindly be passed in favour of the plaintiff and against the defendant, with costs.`, ur: `مدعی کے حق میں اور مدعا علیہ کے خلاف ${rs("amount_claimed").ur} کی وصولی کی ڈگری مع خرچۂ مقدمہ صادر فرمائی جائے۔` },
  basisExtra: "Order XXXVII CPC (summary procedure; leave to defend); Negotiable Instruments Act, 1881; Limitation Act — Article 64/65/73/80 depending on instrument (confirm).",
});
recoverySuit.def.clauses.splice(recoverySuit.def.clauses.findIndex((c) => c.key === "prayer"), 0,
  cl("cause", "That the cause of action arose {{cause_date}} at {{cause_place}}, within the jurisdiction of this Honourable Court.", "یہ کہ وجۂ دعویٰ {{cause_date}} کو بمقام {{cause_place}} پیدا ہوئی، جو اس معزز عدالت کے دائرہ اختیار میں ہے۔"),
  cl("value", `That the value of the suit for court fee and jurisdiction is ${rs("amount_claimed").en}, and the requisite court fee has been affixed.`, `یہ کہ برائے کورٹ فیس و اختیارِ سماعت دعوے کی مالیت ${rs("amount_claimed").ur} ہے اور مطلوبہ کورٹ فیس ادا کر دی گئی ہے۔`),
);

const bail = court({
  slug: "bail-application", mode: "pending", affidavit: true,
  name: { en: "Bail Application", ur: "درخواست ضمانت" },
  desc: ["Draft an application for post-arrest bail, or pre-arrest (protective) bail, in a criminal case.", "فوجداری مقدمے میں بعد از گرفتاری یا قبل از گرفتاری ضمانت کی درخواست کا مسودہ۔"],
  title: { en: "APPLICATION FOR GRANT OF BAIL", ur: "درخواست برائے ضمانت" },
  provisions: [opt("s497", "Section 497 CrPC (post-arrest bail)", "دفعہ 497 ضابطہ فوجداری (ضمانت بعد از گرفتاری)"), opt("s498", "Section 498 CrPC (pre-arrest bail)", "دفعہ 498 ضابطہ فوجداری (ضمانت قبل از گرفتاری)")],
  fields: [
    { key: "fir_no", section: "facts", type: "text", required: true, label: bi("FIR number and date", "ایف آئی آر نمبر اور تاریخ") },
    { key: "police_station", section: "facts", type: "text", required: true, label: bi("Police station", "تھانہ") },
    { key: "offences", section: "facts", type: "text", required: true, label: bi("Offences (sections)", "جرائم (دفعات)"), placeholder: "e.g. 420, 468, 471 PPC" },
    { key: "accused_name", section: "facts", type: "text", required: true, label: bi("Accused / petitioner name and parentage", "ملزم / درخواست گزار کا نام و ولدیت") },
    { key: "arrest_date", section: "facts", type: "date", label: bi("Date of arrest (post-arrest bail)", "تاریخِ گرفتاری (بعد از گرفتاری)"), validation: { notFuture: true },
      showWhen: { field: "provision", op: "eq", value: "s497" }, requiredWhen: { field: "provision", op: "eq", value: "s497" } },
    { key: "first_bail", section: "facts", type: "checkbox", label: bi("This is the first bail application in this case before this court", "اس عدالت میں اس مقدمے کی یہ پہلی درخواست ضمانت ہے") },
  ],
  facts: [
    cl("fir", "That the petitioner {{accused_name}} has been nominated in FIR No. {{fir_no}}, registered at Police Station {{police_station}} for offences under sections {{offences}}.", "یہ کہ درخواست گزار {{accused_name}} کو مقدمہ ایف آئی آر نمبر {{fir_no}}، تھانہ {{police_station}} بجرم {{offences}} میں نامزد کیا گیا ہے۔"),
    cl("arrested", "That the petitioner was arrested on {{arrest_date|date}} and is in judicial custody.", "یہ کہ درخواست گزار کو {{arrest_date|date}} کو گرفتار کیا گیا اور وہ جوڈیشل حراست میں ہے۔", { field: "provision", op: "eq", value: "s497" }),
    cl("apprehend", "That the petitioner apprehends arrest at the hands of the police with mala fide intention to humiliate and harass, and the petitioner is ready to join the investigation.", "یہ کہ درخواست گزار کو بدنیتی پر مبنی تذلیل اور ہراسانی کی غرض سے پولیس کے ہاتھوں گرفتاری کا اندیشہ ہے، اور درخواست گزار تفتیش میں شامل ہونے کو تیار ہے۔", { field: "provision", op: "eq", value: "s498" }),
    cl("first", "That this is the first bail application on behalf of the petitioner in this case before this Honourable Court, and no other such application is pending.", "یہ کہ اس مقدمے میں درخواست گزار کی جانب سے اس معزز عدالت میں یہ پہلی درخواست ضمانت ہے اور کوئی دوسری ایسی درخواست زیرِ التوا نہیں۔", { field: "first_bail", op: "truthy" }),
    cl("surety", "That the petitioner is ready to furnish bail bonds and surety to the satisfaction of this Honourable Court and to abide by any conditions imposed.", "یہ کہ درخواست گزار معزز عدالت کی تسلی کے مطابق مچلکہ و ضمانت داخل کرنے اور عائد کردہ ہر شرط کی پابندی کو تیار ہے۔"),
  ],
  groundsLabel: ["Grounds for bail (e.g. false implication, further inquiry, no recovery)", "ضمانت کی وجوہات (مثلاً جھوٹا ملوث کیا جانا، مزید تحقیقات، عدم برآمدگی)"], minGrounds: 2,
  prayer: { en: "the petitioner may kindly be admitted to bail in the above case.", ur: "درخواست گزار کو مندرجہ بالا مقدمے میں ضمانت پر رہا / ضمانت منظور کی جائے۔" },
  basisExtra: "CrPC ss. 496–498 and principles on bail (further inquiry under s. 497(2), prohibitory clause). Bail is highly fact- and precedent-dependent; this draft must be reviewed and argued by an advocate.",
});

/* ============================ Family court ============================ */

const FAMILY_BASIS =
  "West Pakistan Family Courts Act, 1964 (exclusive jurisdiction over dissolution of marriage, dower, maintenance, restitution of conjugal rights, custody, guardianship, jactitation, dowry articles); Muslim Family Laws Ordinance, 1961; Dissolution of Muslim Marriages Act, 1939; Guardians and Wards Act, 1890; Dowry and Bridal Gifts (Restriction) Act, 1976. Provincial amendments apply. Reviewing lawyer: confirm forum, joinder of claims and annexures (nikahnama, B-forms).";

const familyApp = court({
  slug: "family-court-application", mode: "new", affidavit: true,
  name: { en: "Family Court Application", ur: "فیملی کورٹ درخواست" },
  desc: ["Draft a family suit — dissolution of marriage (khula), dower, maintenance, dowry articles or restitution of conjugal rights.", "عائلی دعوے کا مسودہ — تنسیخِ نکاح (خلع)، حق مہر، نان و نفقہ، جہیز کا سامان یا اعادۂ حقوقِ زوجیت۔"],
  title: { en: "SUIT UNDER THE FAMILY COURTS ACT, 1964", ur: "دعویٰ زیرِ فیملی کورٹس ایکٹ 1964" },
  newCase: { firstLabel: ["Plaintiff (name, parentage, address)", "مدعیہ / مدعی (نام، ولدیت، پتہ)"], secondLabel: ["Defendant (name, parentage, address)", "مدعا علیہ (نام، ولدیت، پتہ)"] },
  sections: [{ key: "facts", title: bi("Marriage and claims", "نکاح اور دعاوی") }],
  fields: [
    { key: "nikah_date", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of nikah", "تاریخِ نکاح") },
    { key: "nikah_place", section: "facts", type: "text", required: true, label: bi("Place of nikah", "مقامِ نکاح") },
    amount("dower", "facts", bi("Dower (haq mehr) fixed (PKR)", "مقررہ حق مہر (روپے)")),
    { key: "children", section: "facts", type: "textarea", label: bi("Children (names and ages), if any", "بچے (نام اور عمریں)، اگر ہوں") },
    { key: "c_khula", section: "facts", type: "checkbox", label: bi("Dissolution of marriage (khula / on grounds)", "تنسیخِ نکاح (خلع / وجوہات کی بنا پر)") },
    { key: "c_dower", section: "facts", type: "checkbox", label: bi("Recovery of unpaid dower", "غیر ادا شدہ حق مہر کی وصولی") },
    { key: "c_maintenance", section: "facts", type: "checkbox", label: bi("Maintenance", "نان و نفقہ") },
    { key: "maintenance_amount", section: "facts", type: "currency", validation: { min: 1 }, label: bi("Monthly maintenance claimed (PKR, total)", "ماہانہ نان و نفقہ کا دعویٰ (روپے، کل)"),
      showWhen: { field: "c_maintenance", op: "truthy" }, requiredWhen: { field: "c_maintenance", op: "truthy" } },
    { key: "c_dowry", section: "facts", type: "checkbox", label: bi("Return of dowry articles", "جہیز کے سامان کی واپسی") },
    { key: "c_restitution", section: "facts", type: "checkbox", label: bi("Restitution of conjugal rights", "اعادۂ حقوقِ زوجیت") },
  ],
  facts: [
    cl("nikah", `That the parties were married on {{nikah_date|date}} at {{nikah_place}}, against dower of ${rs("dower").en}.`, `یہ کہ فریقین کا نکاح {{nikah_date|date}} کو بمقام {{nikah_place}} ${rs("dower").ur} حق مہر کے عوض انجام پایا۔`),
    cl("kids", "That the following children were born of the wedlock: {{children}}", "یہ کہ اس شادی سے درج ذیل بچے پیدا ہوئے: {{children}}", { field: "children", op: "truthy" }),
  ],
  groundsLabel: ["Facts and grounds (one paragraph each)", "حقائق و وجوہات (ہر پیرا الگ)"], minGrounds: 2,
  prayer: { en: "a decree may kindly be passed in favour of the plaintiff for the reliefs claimed above, with costs.", ur: "مدعی/مدعیہ کے حق میں مذکورہ بالا دادرسی کی ڈگری مع خرچہ صادر فرمائی جائے۔" },
  basisExtra: FAMILY_BASIS,
});
familyApp.def.clauses.splice(familyApp.def.clauses.findIndex((c) => c.key === "prayer"), 0,
  cl("r_khula", "That the plaintiff is entitled to a decree for dissolution of marriage, as the parties cannot live together within the limits prescribed by Allah.", "یہ کہ مدعیہ تنسیخِ نکاح کی ڈگری کی حقدار ہے کیونکہ فریقین حدود اللہ کے اندر رہتے ہوئے اکٹھے زندگی نہیں گزار سکتے۔", { field: "c_khula", op: "truthy" }),
  cl("r_dower", `That the dower of ${rs("dower").en} remains unpaid, and the plaintiff is entitled to recover it.`, `یہ کہ ${rs("dower").ur} حق مہر غیر ادا شدہ ہے اور مدعیہ اس کی وصولی کی حقدار ہے۔`, { field: "c_dower", op: "truthy" }),
  cl("r_maint", `That the defendant has failed to maintain the plaintiff and/or the minor children, and maintenance of ${rs("maintenance_amount").en} per month is claimed.`, `یہ کہ مدعا علیہ مدعیہ اور/یا نابالغ بچوں کا نان و نفقہ ادا کرنے میں ناکام رہا ہے، اور ${rs("maintenance_amount").ur} ماہانہ نان و نفقہ کا دعویٰ کیا جاتا ہے۔`, { field: "c_maintenance", op: "truthy" }),
  cl("r_dowry", "That the plaintiff's dowry articles (list attached) are in the possession of the defendant, and the plaintiff is entitled to their return or their value.", "یہ کہ مدعیہ کا جہیز کا سامان (فہرست منسلک) مدعا علیہ کے قبضے میں ہے، اور مدعیہ اس کی واپسی یا اس کی قیمت کی حقدار ہے۔", { field: "c_dowry", op: "truthy" }),
  cl("r_rest", "That the defendant has withdrawn from the society of the plaintiff without lawful cause, and the plaintiff is entitled to restitution of conjugal rights.", "یہ کہ مدعا علیہ بغیر کسی جائز وجہ کے مدعی سے علیحدہ ہو گیا/گئی ہے، اور مدعی اعادۂ حقوقِ زوجیت کا حقدار ہے۔", { field: "c_restitution", op: "truthy" }),
  cl("juris", "That the plaintiff ordinarily resides within the jurisdiction of this Honourable Court, which therefore has jurisdiction.", "یہ کہ مدعیہ/مدعی عام طور پر اس معزز عدالت کے دائرہ اختیار میں رہائش پذیر ہے، لہٰذا اسے سماعت کا اختیار حاصل ہے۔"),
);

const minorsSection: SectionDef = { key: "minors", title: bi("The minor children", "نابالغ بچے"), repeat: { min: 1, max: 10, itemLabel: bi("Child", "بچہ") } };
const minorFields: FieldDef[] = [
  { key: "m_name", section: "minors", type: "text", required: true, label: bi("Child's name", "بچے کا نام") },
  { key: "m_dob", section: "minors", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of birth", "تاریخِ پیدائش") },
  { key: "m_with", section: "minors", type: "text", required: true, label: bi("Currently living with", "فی الوقت کس کے پاس") },
];
const minorList: ClauseDef = { key: "m", kind: "note", repeatOver: "minors", body: {
  en: "    {{$index}}. {{m_name}}, born {{m_dob|date}}, presently with {{m_with}}", ur: "    {{$index}}۔ {{m_name}}، تاریخِ پیدائش {{m_dob|date}}، فی الوقت {{m_with}} کے پاس" } };

const custody = court({
  slug: "child-custody-application", mode: "new", affidavit: true,
  name: { en: "Child Custody Application", ur: "حوالگیٔ اطفال کی درخواست" },
  desc: ["Apply to the Guardian Judge for custody of minor children, explaining why it is in their welfare.", "گارڈین جج کے سامنے نابالغ بچوں کی حوالگی کی درخواست، یہ بتاتے ہوئے کہ یہ ان کی بہبود میں کیوں ہے۔"],
  title: { en: "PETITION FOR CUSTODY OF MINORS", ur: "درخواست برائے حوالگیٔ نابالغان" },
  provisions: [opt("s25", "Section 25 of the Guardians and Wards Act, 1890", "دفعہ 25 گارڈین اینڈ وارڈز ایکٹ 1890")],
  newCase: { firstLabel: ["Petitioner (name, parentage, address)", "درخواست گزار (نام، ولدیت، پتہ)"], secondLabel: ["Respondent (name, parentage, address)", "مسئول علیہ (نام، ولدیت، پتہ)"] },
  sections: [minorsSection, { key: "facts", title: bi("Relationship", "رشتہ") }],
  fields: [...minorFields,
    { key: "petitioner_relation", section: "facts", type: "select", required: true, label: bi("You are the children's", "آپ بچوں کے"), options: [opt("mother", "mother", "والدہ"), opt("father", "father", "والد"), opt("grandparent", "grandparent", "دادا/دادی/نانا/نانی")] }],
  facts: [
    cl("rel", "That the petitioner is the {{petitioner_relation}} of the following minor children:", "یہ کہ درخواست گزار درج ذیل نابالغ بچوں کا/کی {{petitioner_relation}} ہے:"), minorList,
    cl("welfare", "That the welfare of the minors, which is the paramount consideration, lies in their custody being with the petitioner, for the reasons below.", "یہ کہ نابالغان کی بہبود، جو سب سے اہم پہلو ہے، اس میں ہے کہ ان کی تحویل درخواست گزار کے پاس ہو، درج ذیل وجوہات کی بنا پر۔"),
  ],
  groundsLabel: ["Reasons the children's welfare lies with you", "بچوں کی بہبود آپ کے پاس کیوں ہے"], minGrounds: 2,
  prayer: { en: "the custody of the minors may kindly be handed over to the petitioner, and the respondent be directed accordingly.", ur: "نابالغان کی تحویل درخواست گزار کے حوالے کی جائے، اور مسئول علیہ کو اس کے مطابق ہدایت دی جائے۔" },
  basisExtra: FAMILY_BASIS + " Guardians and Wards Act, 1890, ss. 17 and 25 (welfare of the minor); hizanat principles.",
});

const guardianship = court({
  slug: "guardianship-application", mode: "new", affidavit: true,
  name: { en: "Guardianship Application", ur: "سرپرستی کی درخواست" },
  desc: ["Apply to be appointed guardian of a minor's person and/or property (e.g. to deal with inherited property or school/bank matters).", "نابالغ کے شخص اور/یا جائیداد کا سرپرست مقرر ہونے کی درخواست (مثلاً وراثتی جائیداد یا اسکول/بینک کے معاملات کے لیے)۔"],
  title: { en: "PETITION FOR APPOINTMENT AS GUARDIAN", ur: "درخواست برائے تقررِ سرپرست" },
  provisions: [opt("s7_10", "Sections 7 and 10 of the Guardians and Wards Act, 1890", "دفعات 7 و 10 گارڈین اینڈ وارڈز ایکٹ 1890")],
  newCase: { firstLabel: ["Petitioner (name, parentage, address)", "درخواست گزار (نام، ولدیت، پتہ)"], secondLabel: ["Respondents / general public (if any)", "مسئولان / عوام الناس (اگر ہوں)"] },
  sections: [minorsSection, { key: "facts", title: bi("Guardianship", "سرپرستی") }],
  fields: [...minorFields,
    { key: "petitioner_relation", section: "facts", type: "text", required: true, label: bi("Your relation to the minors", "نابالغان سے آپ کا رشتہ") },
    { key: "of_what", section: "facts", type: "radio", required: true, label: bi("Guardian of", "سرپرستی"), options: [opt("person", "the person", "ذات کی"), opt("property", "the property", "جائیداد کی"), opt("both", "the person and property", "ذات اور جائیداد دونوں کی")] },
    { key: "property_details", section: "facts", type: "textarea", label: bi("Minors' property (if any)", "نابالغان کی جائیداد (اگر ہو)"), showWhen: { field: "of_what", op: "in", value: ["property", "both"] }, requiredWhen: { field: "of_what", op: "in", value: ["property", "both"] } },
  ],
  facts: [
    cl("rel", "That the petitioner is the {{petitioner_relation}} of the following minors:", "یہ کہ درخواست گزار درج ذیل نابالغان کا/کی {{petitioner_relation}} ہے:"), minorList,
    cl("prop", "That the minors own the following property: {{property_details}}", "یہ کہ نابالغان درج ذیل جائیداد کے مالک ہیں: {{property_details}}", { field: "property_details", op: "truthy" }),
    cl("fit", "That the petitioner is a fit and proper person to act as guardian, has no interest adverse to the minors, and undertakes to act in their best interest and to account to the Court as required.", "یہ کہ درخواست گزار سرپرست بننے کا اہل اور موزوں شخص ہے، نابالغان کے مخالف کوئی مفاد نہیں رکھتا، اور ان کے بہترین مفاد میں کام کرنے اور حسبِ ضرورت عدالت کو حساب دینے کا اقرار کرتا ہے۔"),
  ],
  groundsLabel: ["Why the appointment is needed", "تقرر کی ضرورت کیوں ہے"], minGrounds: 1,
  prayer: { en: "the petitioner may kindly be appointed guardian of {{of_what}} of the above minors.", ur: "درخواست گزار کو مندرجہ بالا نابالغان کی {{of_what}} کا سرپرست مقرر کیا جائے۔" },
  basisExtra: FAMILY_BASIS + " Guardians and Wards Act, 1890, ss. 7, 10, 17; permission of the Court is required for dealing with a minor's immovable property (s. 29).",
});

const maintenance = court({
  slug: "maintenance-application", mode: "new", affidavit: true,
  name: { en: "Maintenance Application", ur: "نان و نفقہ کی درخواست" },
  desc: ["Claim monthly maintenance for a wife and/or children from the husband/father before the Family Court.", "فیملی کورٹ میں شوہر/والد سے بیوی اور/یا بچوں کے ماہانہ نان و نفقہ کا دعویٰ۔"],
  title: { en: "SUIT FOR RECOVERY OF MAINTENANCE", ur: "دعویٰ برائے وصولیٔ نان و نفقہ" },
  newCase: { firstLabel: ["Plaintiff(s) (wife and/or minors through mother)", "مدعیان (بیوی اور/یا نابالغان بذریعہ والدہ)"], secondLabel: ["Defendant (husband / father)", "مدعا علیہ (شوہر / والد)"] },
  fields: [
    { key: "nikah_date", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of nikah", "تاریخِ نکاح") },
    { key: "since", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Maintenance not paid since", "نان و نفقہ کب سے ادا نہیں ہوا") },
    { key: "defendant_income", section: "facts", type: "text", required: true, label: bi("Defendant's occupation and income", "مدعا علیہ کا پیشہ اور آمدن") },
    { key: "claims", section: "facts", type: "textarea", required: true, label: bi("Monthly maintenance claimed for each person", "ہر فرد کے لیے ماہانہ نان و نفقہ کا دعویٰ"), placeholder: "e.g. Wife: Rs. 30,000; Ali (8): Rs. 20,000; Sara (5): Rs. 20,000" },
    { key: "past", section: "facts", type: "checkbox", label: bi("Also claim past maintenance from the above date", "مذکورہ تاریخ سے گزشتہ نان و نفقہ کا دعویٰ بھی") },
  ],
  facts: [
    cl("nikah", "That the plaintiff and the defendant were married on {{nikah_date|date}}.", "یہ کہ مدعیہ اور مدعا علیہ کا نکاح {{nikah_date|date}} کو ہوا۔"),
    cl("neglect", "That the defendant has neglected and refused to maintain the plaintiff(s) since {{since|date}}.", "یہ کہ مدعا علیہ {{since|date}} سے مدعیان کے نان و نفقہ سے غفلت برت رہا ہے اور انکاری ہے۔"),
    cl("means", "That the defendant is {{defendant_income}} and has sufficient means to pay maintenance.", "یہ کہ مدعا علیہ {{defendant_income}} ہے اور نان و نفقہ ادا کرنے کی مکمل استطاعت رکھتا ہے۔"),
    cl("claims", "That the plaintiff(s) claim maintenance as follows: {{claims}}", "یہ کہ مدعیان درج ذیل نان و نفقہ کا دعویٰ کرتے ہیں: {{claims}}"),
  ],
  groundsLabel: ["Other facts", "دیگر حقائق"], minGrounds: 1,
  prayer: { en: "a decree for maintenance as claimed above may kindly be passed against the defendant, together with past maintenance where claimed, interim maintenance pending the suit, and costs.", ur: "مدعا علیہ کے خلاف مذکورہ بالا نان و نفقہ کی ڈگری، جہاں دعویٰ کیا گیا گزشتہ نان و نفقہ، دورانِ مقدمہ عبوری نان و نفقہ، اور خرچۂ مقدمہ کے ساتھ صادر فرمائی جائے۔" },
  basisExtra: FAMILY_BASIS + " Family Courts Act, 1964, s. 17-A (interim maintenance); MFLO, 1961, s. 9.",
});
maintenance.def.clauses.splice(maintenance.def.clauses.findIndex((c) => c.key === "prayer"), 0,
  cl("pastc", "That past maintenance is also claimed from {{since|date}}.", "یہ کہ {{since|date}} سے گزشتہ نان و نفقہ کا بھی دعویٰ کیا جاتا ہے۔", { field: "past", op: "truthy" }));

export const COURT: LibraryTemplate[] = [adjournment, certifiedCopies, restoration, exemption, witnesses, production, extension, transfer, stay, interim, civilSuit, recoverySuit, familyApp, bail];
export const FAMILY_COURT: LibraryTemplate[] = [custody, guardianship, maintenance];
