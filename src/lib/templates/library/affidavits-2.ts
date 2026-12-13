import type { ClauseDef, FieldDef } from "@/lib/engine";
import {
  AFFIDAVIT_BASIS, AFFIDAVIT_FORMALITIES, affidavitClose, affidavitPreamble, affidavitTitle, affidavitTruth, amount, bi, deponentFields,
  deponentSection, executionFields, executionSection, rs, SEED_TAG, type LibraryTemplate,
} from "./common";
import { base, purposeClause, purposeField } from "./affidavits";

const c = (key: string, en: string, ur: string, includeWhen?: ClauseDef["includeWhen"]): ClauseDef => ({ key, kind: "clause", includeWhen, body: { en, ur } });

/* ---------------- Financial support ---------------- */
const financialSupport = base("affidavit-financial-support", "Affidavit of Financial Support", "مالی کفالت کا بیانِ حلفی",
  "Declare that you will financially support someone, e.g. for a student visa, admission or travel.",
  "حلفاً بیان کریں کہ آپ کسی کی مالی کفالت کریں گے، مثلاً اسٹوڈنٹ ویزا، داخلے یا سفر کے لیے۔",
  bi("Support details", "کفالت کی تفصیل"),
  [
    { key: "beneficiary", section: "facts", type: "text", required: true, label: bi("Person you will support", "جس شخص کی کفالت کریں گے") },
    { key: "beneficiary_relation", section: "facts", type: "text", required: true, label: bi("Their relation to you", "آپ سے رشتہ"), placeholder: "e.g. son" },
    { key: "occupation", section: "facts", type: "text", required: true, label: bi("Your occupation / source of income", "آپ کا پیشہ / ذریعہ آمدن") },
    amount("annual_income", "facts", bi("Your annual income (PKR)", "آپ کی سالانہ آمدن (روپے)")),
    { key: "support_for", section: "facts", type: "textarea", required: true, label: bi("What you will pay for", "کن اخراجات کی ذمہ داری لیں گے"), placeholder: "e.g. tuition fees, living and travel expenses during the course of study in the United Kingdom" },
    purposeField(),
  ],
  [
    c("relation", "That {{beneficiary}} is my {{beneficiary_relation}}.", "یہ کہ {{beneficiary}} میرے/میری {{beneficiary_relation}} ہیں۔"),
    c("income", `That I am {{occupation}} and my annual income is ${rs("annual_income").en}.`, `یہ کہ میں {{occupation}} ہوں اور میری سالانہ آمدن ${rs("annual_income").ur} ہے۔`),
    c("undertake", "That I undertake to bear the following expenses of {{beneficiary}}: {{support_for}}, and that I have sufficient means to do so.", "یہ کہ میں {{beneficiary}} کے درج ذیل اخراجات برداشت کرنے کا اقرار کرتا/کرتی ہوں: {{support_for}}، اور میرے پاس اس کے لیے کافی وسائل موجود ہیں۔"),
    purposeClause,
  ]);

/* ---------------- Ownership ---------------- */
const ownership = base("affidavit-ownership", "Affidavit of Ownership", "ملکیت کا بیانِ حلفی",
  "Declare on oath that you own a property, vehicle or other asset.",
  "حلفاً بیان کریں کہ آپ کسی جائیداد، گاڑی یا دیگر اثاثے کے مالک ہیں۔",
  bi("The asset", "اثاثہ"),
  [
    { key: "asset", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Description of the asset", "اثاثے کی تفصیل"), placeholder: "e.g. Honda City car, registration No. LEA-1234, chassis No. ..." },
    { key: "acquired_how", section: "facts", type: "text", required: true, label: bi("How you acquired it", "یہ کیسے حاصل کیا"), placeholder: "e.g. purchased from Mr. X on 1 May 2020 / inherited from my father" },
    { key: "in_possession", section: "facts", type: "checkbox", label: bi("It is in my possession", "یہ میرے قبضے میں ہے") },
    purposeField(),
  ],
  [
    c("owner", "That I am the sole and lawful owner of {{asset}}, which I acquired as follows: {{acquired_how}}.", "یہ کہ میں {{asset}} کا واحد اور جائز مالک ہوں، جو میں نے اس طرح حاصل کیا: {{acquired_how}}۔"),
    c("poss", "That the said asset is in my possession.", "یہ کہ مذکورہ اثاثہ میرے قبضے میں ہے۔", { field: "in_possession", op: "truthy" }),
    c("clear", "That no other person has any right, title or interest in it, and it is not subject to any charge, lien or dispute.", "یہ کہ اس میں کسی دوسرے شخص کا کوئی حق، ملکیت یا مفاد نہیں، اور یہ کسی بار، رہن یا تنازعہ سے مشروط نہیں۔"),
    purposeClause,
  ]);

/* ---------------- Heirs (affidavit and declaration share one structure) ---------------- */
function heirs(docSlug: string, name: { en: string; ur: string }, kind: "affidavit" | "declaration"): LibraryTemplate {
  const fields: FieldDef[] = [
    ...deponentFields(),
    { key: "deponent_relation_to_deceased", section: "deceased", type: "text", required: true, label: bi("Your relation to the deceased", "مرحوم سے آپ کا رشتہ"), placeholder: "e.g. son" },
    { key: "deceased_name", section: "deceased", type: "text", required: true, label: bi("Name of the deceased", "مرحوم کا نام") },
    { key: "deceased_parent", section: "deceased", type: "text", required: true, label: bi("Deceased's father's / husband's name", "مرحوم کے والد / شوہر کا نام") },
    { key: "deceased_cnic", section: "deceased", type: "cnic", sensitive: true, label: bi("Deceased's CNIC (optional)", "مرحوم کا شناختی کارڈ (اختیاری)") },
    { key: "date_of_death", section: "deceased", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of death", "تاریخِ وفات") },
    { key: "place_of_death", section: "deceased", type: "text", required: true, label: bi("Place of death", "مقامِ وفات") },
    { key: "death_certificate", section: "deceased", type: "text", label: bi("Death certificate No. / issuing union council (optional)", "ڈیتھ سرٹیفکیٹ نمبر / یونین کونسل (اختیاری)") },
    { key: "heir_name", section: "heirs", type: "text", required: true, label: bi("Name", "نام") },
    { key: "heir_relation", section: "heirs", type: "text", required: true, label: bi("Relation to the deceased", "مرحوم سے رشتہ"), placeholder: "e.g. widow / son / daughter" },
    { key: "heir_cnic", section: "heirs", type: "text", sensitive: true, label: bi("CNIC / B-Form No. (if any)", "شناختی کارڈ / ب فارم نمبر (اگر ہو)") },
    purposeField("deceased"),
    ...executionFields(),
  ];
  const clauses: ClauseDef[] = [
    kind === "affidavit" ? affidavitTitle("(HEIRSHIP)", "(وراثت)") : { key: "title", kind: "title", body: { en: "DECLARATION OF LEGAL HEIRS\n(on oath)", ur: "اعلانِ ورثاء\n(حلفیہ)" } },
    affidavitPreamble,
    c("death", "That {{deceased_name}}, son/daughter/wife of {{deceased_parent}}, my {{deponent_relation_to_deceased}}, died at {{place_of_death}} on {{date_of_death|date}}.",
      "یہ کہ {{deceased_name}} ولد/زوجہ {{deceased_parent}}، جو میرے {{deponent_relation_to_deceased}} تھے، بتاریخ {{date_of_death|date}} بمقام {{place_of_death}} وفات پا گئے۔"),
    c("dcnic", "That the deceased held CNIC No. {{deceased_cnic}}.", "یہ کہ مرحوم کا شناختی کارڈ نمبر {{deceased_cnic}} تھا۔", { field: "deceased_cnic", op: "truthy" }),
    c("cert", "That the death was registered: {{death_certificate}}.", "یہ کہ وفات کا اندراج ہوا: {{death_certificate}}۔", { field: "death_certificate", op: "truthy" }),
    c("heirs_intro", "That the deceased left behind the following legal heirs ({{$count:heirs}} in number), and no other:", "یہ کہ مرحوم نے درج ذیل قانونی ورثاء (تعداد {{$count:heirs}}) چھوڑے، ان کے علاوہ کوئی نہیں:"),
    { key: "heir", kind: "note", repeatOver: "heirs", body: {
      en: "    {{$index}}. {{heir_name}} — {{heir_relation}} {{heir_cnic?}}", ur: "    {{$index}}۔ {{heir_name}} — {{heir_relation}} {{heir_cnic?}}" } },
    c("no_other", "That apart from the above, the deceased left no other heir, and no other person is entitled to inherit from the deceased.", "یہ کہ مذکورہ بالا کے علاوہ مرحوم کا کوئی اور وارث نہیں، اور کوئی دوسرا شخص مرحوم کی وراثت کا حقدار نہیں۔"),
    c("shares", "That the shares of the heirs shall be determined in accordance with the personal law applicable to the deceased.", "یہ کہ ورثاء کے حصے مرحوم پر لاگو شخصی قانون کے مطابق طے ہوں گے۔"),
    purposeClause, affidavitTruth, ...affidavitClose,
  ];
  return { docSlug, variantSlug: "standard", def: {
    documentName: bi(name.en, name.ur), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "List the legal heirs of a deceased person on oath, e.g. for succession, bank, NADRA or property transfer.",
    documentDescriptionUr: "مرحوم کے قانونی ورثاء کی حلفیہ فہرست، مثلاً جانشینی، بینک، نادرا یا جائیداد کی منتقلی کے لیے۔",
    languages: ["en", "ur"], changeNotes: SEED_TAG, formalities: { ...AFFIDAVIT_FORMALITIES, witnesses: 2 },
    legalBasis: AFFIDAVIT_BASIS + " Succession: the applicable personal law determines heirs and shares; for bank balances and movables, a succession certificate (Succession Act, 1925) or NADRA letter of administration/succession certificate (Letters of Administration and Succession Certificates Act, 2020) may be required. Reviewing lawyer: verify the list of heirs against the applicable law.",
    sections: [deponentSection, { key: "deceased", title: bi("The deceased", "مرحوم") },
      { key: "heirs", title: bi("Legal heirs", "قانونی ورثاء"), description: bi("Add every legal heir.", "ہر قانونی وارث شامل کریں۔"), repeat: { min: 1, max: 30, itemLabel: bi("Heir", "وارث") } }, executionSection],
    fields, clauses,
  } };
}

/* ---------------- Unmarried status ---------------- */
const unmarried = base("affidavit-unmarried-status", "Affidavit of Unmarried Status", "غیر شادی شدہ ہونے کا بیانِ حلفی",
  "Declare on oath that you have never been married (often requested by NADRA, embassies and employers).",
  "حلفاً بیان کریں کہ آپ کا کبھی نکاح نہیں ہوا (اکثر نادرا، سفارت خانے اور آجر طلب کرتے ہیں)۔",
  bi("Your status", "آپ کی حیثیت"),
  [
    { key: "date_of_birth", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of birth", "تاریخِ پیدائش") },
    purposeField(),
  ],
  [
    c("dob", "That I was born on {{date_of_birth|date}}.", "یہ کہ میری تاریخِ پیدائش {{date_of_birth|date}} ہے۔"),
    c("unmarried", "That I am unmarried and have never contracted a marriage (nikah) with anyone, in Pakistan or abroad.", "یہ کہ میں غیر شادی شدہ ہوں اور پاکستان یا بیرونِ ملک کبھی کسی سے نکاح نہیں کیا۔"),
    c("engaged", "That I am free to marry and there is no legal impediment to my marriage.", "یہ کہ میں نکاح کرنے کے لیے آزاد ہوں اور میرے نکاح میں کوئی قانونی رکاوٹ نہیں۔"),
    purposeClause,
  ]);

/* ---------------- No criminal record ---------------- */
const noCriminal = base("affidavit-no-criminal-record", "Affidavit of No Criminal Record", "عدم مجرمانہ ریکارڈ کا بیانِ حلفی",
  "Declare on oath that you have not been convicted and no criminal case is pending against you. (An official police character certificate may still be required.)",
  "حلفاً بیان کریں کہ آپ کو کبھی سزا نہیں ہوئی اور آپ کے خلاف کوئی فوجداری مقدمہ زیرِ التوا نہیں۔ (سرکاری پولیس کریکٹر سرٹیفکیٹ پھر بھی درکار ہو سکتا ہے۔)",
  bi("Declaration", "اقرار"),
  [purposeField()],
  [
    c("convicted", "That I have never been convicted of any criminal offence by any court in Pakistan or abroad.", "یہ کہ مجھے پاکستان یا بیرونِ ملک کسی عدالت نے کبھی کسی فوجداری جرم میں سزا نہیں دی۔"),
    c("pending", "That no criminal case, FIR or inquiry is pending against me to the best of my knowledge.", "یہ کہ میرے علم کے مطابق میرے خلاف کوئی فوجداری مقدمہ، ایف آئی آر یا انکوائری زیرِ التوا نہیں۔"),
    c("character", "That I have not been declared a proclaimed offender and am of good character.", "یہ کہ مجھے کبھی اشتہاری قرار نہیں دیا گیا اور میں اچھے کردار کا حامل ہوں۔"),
    purposeClause,
  ]);

/* ---------------- Undertaking on oath ---------------- */
const undertakingAffidavit: LibraryTemplate = {
  docSlug: "affidavit-undertaking", variantSlug: "standard",
  def: {
    documentName: bi("Affidavit of Undertaking", "ضمانتی بیانِ حلفی"), variantName: bi("Standard", "معیاری"),
    documentDescriptionEn: "Promise something on oath — for example to submit documents, comply with conditions, or not to repeat an act.",
    documentDescriptionUr: "حلفاً کوئی وعدہ کریں — مثلاً دستاویزات جمع کرانا، شرائط کی پابندی، یا کسی عمل کو نہ دہرانا۔",
    languages: ["en", "ur"], legalBasis: AFFIDAVIT_BASIS, changeNotes: SEED_TAG, formalities: AFFIDAVIT_FORMALITIES,
    sections: [deponentSection, { key: "items", title: bi("What you undertake", "آپ کا اقرار"), repeat: { min: 1, max: 10, itemLabel: bi("Undertaking", "اقرار") } },
      { key: "addressee", title: bi("Given to", "کس کو") }, executionSection],
    fields: [
      ...deponentFields(),
      { key: "item", section: "items", type: "textarea", required: true, validation: { minLength: 5 }, label: bi("I undertake that…", "میں اقرار کرتا/کرتی ہوں کہ…") },
      { key: "addressee", section: "addressee", type: "text", required: true, label: bi("Undertaking given to", "اقرار کس کے حق میں"), placeholder: "e.g. the Registrar, University of the Punjab" },
      ...executionFields(),
    ],
    clauses: [
      affidavitTitle("(UNDERTAKING)", "(اقرار نامہ)"), affidavitPreamble,
      c("to", "That I make this undertaking in favour of {{addressee}}.", "یہ کہ میں یہ اقرار {{addressee}} کے حق میں کر رہا/رہی ہوں۔"),
      { key: "item", kind: "clause", repeatOver: "items", body: { en: "That I undertake that {{item}}", ur: "یہ کہ میں اقرار کرتا/کرتی ہوں کہ {{item}}" } },
      c("breach", "That if I fail to honour this undertaking, I shall be liable to such action as is permissible under law.", "یہ کہ اگر میں اس اقرار کی پاسداری نہ کروں تو میرے خلاف قانون کے مطابق کارروائی کی جا سکے گی۔"),
      affidavitTruth, ...affidavitClose,
    ],
  },
};

/* ---------------- Family affidavits ---------------- */
const marriage = base("marriage-affidavit", "Marriage-Related Affidavit", "نکاح سے متعلق بیانِ حلفی",
  "Declare on oath that you are married to a named person, e.g. for a spouse visa, NADRA family registration or name change.",
  "حلفاً بیان کریں کہ آپ کا نکاح فلاں شخص سے ہوا ہے، مثلاً اسپاؤس ویزا، نادرا فیملی رجسٹریشن یا نام کی تبدیلی کے لیے۔",
  bi("The marriage", "نکاح"),
  [
    { key: "spouse_name", section: "facts", type: "text", required: true, label: bi("Spouse's name", "شریکِ حیات کا نام") },
    { key: "spouse_cnic", section: "facts", type: "cnic", sensitive: true, label: bi("Spouse's CNIC (optional)", "شریکِ حیات کا شناختی کارڈ (اختیاری)") },
    { key: "nikah_date", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Date of nikah", "تاریخِ نکاح") },
    { key: "nikah_place", section: "facts", type: "text", required: true, label: bi("Place of nikah", "مقامِ نکاح") },
    { key: "nikahnama", section: "facts", type: "text", label: bi("Nikahnama registration (union council, No.) — optional", "نکاح نامہ اندراج (یونین کونسل، نمبر) — اختیاری") },
    { key: "living_together", section: "facts", type: "checkbox", label: bi("We are living together as husband and wife", "ہم میاں بیوی کی حیثیت سے ساتھ رہ رہے ہیں") },
    purposeField(),
  ],
  [
    c("married", "That my nikah was solemnised with {{spouse_name}} on {{nikah_date|date}} at {{nikah_place}}.", "یہ کہ میرا نکاح {{spouse_name}} کے ساتھ بتاریخ {{nikah_date|date}} بمقام {{nikah_place}} انجام پایا۔"),
    c("scnic", "That my spouse holds CNIC No. {{spouse_cnic}}.", "یہ کہ میرے شریکِ حیات کا شناختی کارڈ نمبر {{spouse_cnic}} ہے۔", { field: "spouse_cnic", op: "truthy" }),
    c("reg", "That the nikah was registered as follows: {{nikahnama}}.", "یہ کہ نکاح کا اندراج اس طرح ہوا: {{nikahnama}}۔", { field: "nikahnama", op: "truthy" }),
    c("subsisting", "That the said marriage is subsisting and has not been dissolved.", "یہ کہ مذکورہ نکاح قائم ہے اور منسوخ نہیں ہوا۔"),
    c("together", "That we are living together as husband and wife.", "یہ کہ ہم میاں بیوی کی حیثیت سے ساتھ رہ رہے ہیں۔", { field: "living_together", op: "truthy" }),
    purposeClause,
  ]);

const consent = base("consent-affidavit", "Consent Affidavit", "رضامندی کا بیانِ حلفی",
  "A parent's consent on oath — e.g. for a minor child's passport, travel abroad with the other parent, or admission.",
  "والد/والدہ کی حلفیہ رضامندی — مثلاً نابالغ بچے کے پاسپورٹ، دوسرے والد/والدہ کے ساتھ بیرونِ ملک سفر یا داخلے کے لیے۔",
  bi("Consent details", "رضامندی کی تفصیل"),
  [
    { key: "child_name", section: "facts", type: "text", required: true, label: bi("Child's name", "بچے کا نام") },
    { key: "child_dob", section: "facts", type: "date", required: true, validation: { notFuture: true }, label: bi("Child's date of birth", "بچے کی تاریخِ پیدائش") },
    { key: "child_bform", section: "facts", type: "text", sensitive: true, label: bi("Child's B-Form No. (optional)", "بچے کا ب فارم نمبر (اختیاری)") },
    { key: "deponent_role", section: "facts", type: "radio", required: true, label: bi("You are the child's", "آپ بچے کے"), options: [
      { value: "father", label: bi("father", "والد") }, { value: "mother", label: bi("mother", "والدہ") }, { value: "guardian", label: bi("legal guardian", "قانونی سرپرست") },
    ] },
    { key: "consent_to", section: "facts", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("You consent to…", "آپ رضامند ہیں کہ…"), placeholder: "e.g. the child travelling to Saudi Arabia with the mother for Umrah from 1 to 20 January 2027" },
    purposeField(),
  ],
  [
    c("parent", "That I am the {{deponent_role}} of the minor {{child_name}}, born on {{child_dob|date}}.", "یہ کہ میں نابالغ {{child_name}}، تاریخِ پیدائش {{child_dob|date}}، کا/کی {{deponent_role}} ہوں۔"),
    c("bform", "That the child's B-Form number is {{child_bform}}.", "یہ کہ بچے کا ب فارم نمبر {{child_bform}} ہے۔", { field: "child_bform", op: "truthy" }),
    c("consent", "That I hereby give my free and full consent to {{consent_to}}.", "یہ کہ میں بذریعہ ہذا آزادانہ اور مکمل رضامندی دیتا/دیتی ہوں کہ {{consent_to}}۔"),
    c("no_objection", "That I shall raise no objection to the above, now or in future.", "یہ کہ مجھے مذکورہ بالا پر نہ اب اور نہ آئندہ کوئی اعتراض ہوگا۔"),
    purposeClause,
  ]);

export const AFFIDAVITS_2: LibraryTemplate[] = [
  financialSupport, ownership, heirs("affidavit-heirship", { en: "Affidavit of Heirship", ur: "وراثت کا بیانِ حلفی" }, "affidavit"),
  unmarried, noCriminal, undertakingAffidavit, marriage, consent,
  heirs("declaration-of-heirs", { en: "Declaration of Heirs", ur: "اعلانِ ورثاء" }, "declaration"),
];
