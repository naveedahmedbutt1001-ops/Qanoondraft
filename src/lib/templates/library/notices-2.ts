import type { ClauseDef, FieldDef } from "@/lib/engine";
import { amount, bi, cl, rs, type LibraryTemplate } from "./common";
import { common, footer, header, NOTICE_BASIS, partyFields, sections } from "./notices";

function notice(o: {
  slug: string; name: { en: string; ur: string }; desc: [string, string]; sub: [string, string]; detailsTitle: [string, string];
  fields: FieldDef[]; clauses: ClauseDef[]; demand: { en: string; ur: string }; basisExtra?: string;
}): LibraryTemplate {
  const c = common(o.slug, o.name, o.desc);
  return { docSlug: c.docSlug, variantSlug: c.variantSlug, def: { ...c.base,
    legalBasis: NOTICE_BASIS + (o.basisExtra ? ` ${o.basisExtra}` : ""),
    sections: sections(bi(o.detailsTitle[0], o.detailsTitle[1])),
    fields: [...partyFields, ...o.fields],
    clauses: [...header(o.sub[0], o.sub[1]), ...o.clauses, ...footer(o.demand)],
  } };
}

const breach = notice({
  slug: "notice-breach-of-contract", name: { en: "Legal Notice for Breach of Contract", ur: "خلاف ورزیٔ معاہدہ کا قانونی نوٹس" },
  desc: ["Put the other party on notice that they have broken an agreement and demand that they comply or compensate you.", "فریقِ مخالف کو مطلع کریں کہ اس نے معاہدے کی خلاف ورزی کی ہے اور تعمیل یا ہرجانے کا مطالبہ کریں۔"],
  sub: ["(BREACH OF CONTRACT)", "(خلاف ورزیٔ معاہدہ)"], detailsTitle: ["The agreement and breach", "معاہدہ اور خلاف ورزی"],
  fields: [
    { key: "agreement", section: "details", type: "text", required: true, label: bi("The agreement", "معاہدہ"), placeholder: "e.g. supply agreement dated 1 March 2026" },
    { key: "obligation", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("What the recipient was obliged to do", "وصول کنندہ پر کیا لازم تھا") },
    { key: "breach", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("How they breached it", "خلاف ورزی کیسے کی") },
    { key: "demand", section: "details", type: "radio", required: true, label: bi("You demand", "آپ کا مطالبہ"), options: [
      { value: "perform", label: bi("that they perform the agreement", "معاہدے کی تعمیل") }, { value: "compensate", label: bi("compensation", "ہرجانہ") },
      { value: "both", label: bi("performance and compensation", "تعمیل اور ہرجانہ") },
    ] },
    { ...amount("loss", "details", bi("Loss / compensation claimed (PKR)", "نقصان / ہرجانے کا دعویٰ (روپے)"), false),
      showWhen: { field: "demand", op: "in", value: ["compensate", "both"] }, requiredWhen: { field: "demand", op: "in", value: ["compensate", "both"] } },
  ],
  clauses: [
    cl("agreement", "That under {{agreement}}, you were obliged as follows: {{obligation}}", "یہ کہ {{agreement}} کے تحت آپ پر درج ذیل لازم تھا: {{obligation}}"),
    cl("breach", "That you have committed a breach of the said agreement, in that: {{breach}}", "یہ کہ آپ نے مذکورہ معاہدے کی خلاف ورزی کی ہے، بایں طور کہ: {{breach}}"),
    cl("perform", "You are called upon to perform your obligations under the agreement fully within {{days_to_comply}} days of receipt of this notice.", "آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر معاہدے کے تحت اپنی ذمہ داریاں مکمل طور پر ادا کریں۔", { field: "demand", op: "in", value: ["perform", "both"] }),
    cl("comp", `That the breach has caused loss, and you are called upon to pay compensation of ${rs("loss").en} within {{days_to_comply}} days of receipt of this notice.`, `یہ کہ اس خلاف ورزی سے نقصان ہوا ہے، اور آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر ${rs("loss").ur} بطور ہرجانہ ادا کریں۔`, { field: "demand", op: "in", value: ["compensate", "both"] }),
  ],
  demand: { en: "comply with the above demands", ur: "مذکورہ مطالبات کی تعمیل نہ کریں" },
  basisExtra: "Specific Relief Act, 1877 (specific performance) where performance is sought.",
});

const propertyDispute = notice({
  slug: "notice-property-dispute", name: { en: "Legal Notice for Property Dispute", ur: "جائیداد کے تنازعہ کا قانونی نوٹس" },
  desc: ["Demand that someone stop interfering with, encroaching on, or occupying your property.", "کسی سے مطالبہ کریں کہ وہ آپ کی جائیداد میں مداخلت، تجاوز یا قبضہ ختم کرے۔"],
  sub: ["(PROPERTY)", "(جائیداد)"], detailsTitle: ["The property and dispute", "جائیداد اور تنازعہ"],
  fields: [
    { key: "property", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("The property", "جائیداد"), placeholder: "address, plot/khasra no., area" },
    { key: "title_basis", section: "details", type: "text", required: true, label: bi("Your ownership / possession is based on", "آپ کی ملکیت / قبضے کی بنیاد") },
    { key: "act", section: "details", type: "select", required: true, label: bi("What the recipient has done", "وصول کنندہ نے کیا کیا"), options: [
      { value: "encroached", label: bi("encroached upon part of the property", "جائیداد کے کچھ حصے پر تجاوز کیا") },
      { value: "occupied", label: bi("illegally occupied the property", "جائیداد پر ناجائز قبضہ کیا") },
      { value: "interfered", label: bi("interfered with my possession / use", "میرے قبضے / استعمال میں مداخلت کی") },
      { value: "claimed", label: bi("falsely claimed ownership", "ملکیت کا جھوٹا دعویٰ کیا") },
    ] },
    { key: "facts", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("Facts (dates, what happened)", "حقائق (تاریخیں، کیا ہوا)") },
  ],
  clauses: [
    cl("owner", "That {{sender_name}} is the lawful owner / in lawful possession of {{property}}, on the basis of {{title_basis}}.", "یہ کہ {{sender_name}} بربنائے {{title_basis}} {{property}} کے جائز مالک / جائز قابض ہیں۔"),
    cl("act", "That you have {{act}}, as follows: {{facts}}", "یہ کہ آپ نے {{act}}، بایں طور: {{facts}}"),
    cl("unlawful", "That your acts are unlawful and without any right, title or authority.", "یہ کہ آپ کے یہ افعال غیر قانونی ہیں اور کسی حق، ملکیت یا اختیار کے بغیر ہیں۔"),
    cl("demand", "You are called upon, within {{days_to_comply}} days of receipt of this notice, to cease all such acts, remove any encroachment or construction, and restore vacant possession where applicable.", "آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر ایسے تمام افعال بند کریں، کوئی بھی تجاوز یا تعمیر ہٹائیں، اور جہاں لاگو ہو خالی قبضہ بحال کریں۔"),
  ],
  demand: { en: "comply with this notice", ur: "اس نوٹس کی تعمیل نہ کریں" },
  basisExtra: "Specific Relief Act, 1877 (ss. 8–9 recovery of possession, s. 42 declaration, s. 54 injunction); Illegal Dispossession Act, 2005 (unlawful dispossession by land grabbers) — reviewing lawyer to choose the forum.",
});

const termination = notice({
  slug: "notice-contract-termination", name: { en: "Legal Notice for Contract Termination", ur: "اختتامِ معاہدہ کا قانونی نوٹس" },
  desc: ["Formally terminate an agreement, citing the clause or breach relied on, and set out what must happen next.", "معاہدہ باقاعدہ ختم کریں، متعلقہ شق یا خلاف ورزی کا حوالہ دیتے ہوئے، اور آئندہ اقدامات بیان کریں۔"],
  sub: ["(TERMINATION OF AGREEMENT)", "(اختتامِ معاہدہ)"], detailsTitle: ["The agreement", "معاہدہ"],
  fields: [
    { key: "agreement", section: "details", type: "text", required: true, label: bi("The agreement", "معاہدہ") },
    { key: "grounds", section: "details", type: "radio", required: true, label: bi("Terminated under", "اختتام کی بنیاد"), options: [
      { value: "clause", label: bi("a termination clause in the agreement", "معاہدے کی اختتامی شق") }, { value: "breach", label: bi("the recipient's breach", "وصول کنندہ کی خلاف ورزی") },
    ] },
    { key: "clause_ref", section: "details", type: "text", label: bi("Clause relied on", "متعلقہ شق"), showWhen: { field: "grounds", op: "eq", value: "clause" }, requiredWhen: { field: "grounds", op: "eq", value: "clause" } },
    { key: "breach", section: "details", type: "textarea", label: bi("The breach", "خلاف ورزی"), showWhen: { field: "grounds", op: "eq", value: "breach" }, requiredWhen: { field: "grounds", op: "eq", value: "breach" } },
    { key: "effective_date", section: "details", type: "date", required: true, label: bi("Termination effective from", "اختتام کب سے مؤثر") },
    { key: "obligations", section: "details", type: "textarea", label: bi("What the recipient must do now (optional)", "وصول کنندہ کو اب کیا کرنا ہوگا (اختیاری)"), placeholder: "e.g. return all equipment and settle invoices up to the termination date" },
  ],
  clauses: [
    cl("agreement", "That {{sender_name}} and you are parties to {{agreement}}.", "یہ کہ {{sender_name}} اور آپ {{agreement}} کے فریق ہیں۔"),
    cl("clause", "That in exercise of the right under {{clause_ref}} of the agreement, the agreement is hereby terminated with effect from {{effective_date|date}}.", "یہ کہ معاہدے کی {{clause_ref}} کے تحت حاصل حق کے استعمال میں معاہدہ بذریعہ ہذا {{effective_date|date}} سے ختم کیا جاتا ہے۔", { field: "grounds", op: "eq", value: "clause" }),
    cl("breach", "That you have committed a material breach of the agreement, namely {{breach}}, and the agreement is accordingly terminated with effect from {{effective_date|date}}.", "یہ کہ آپ نے معاہدے کی بنیادی خلاف ورزی کی ہے، یعنی {{breach}}، لہٰذا معاہدہ {{effective_date|date}} سے ختم کیا جاتا ہے۔", { field: "grounds", op: "eq", value: "breach" }),
    cl("obl", "You are required to: {{obligations}}", "آپ پر لازم ہے کہ: {{obligations}}", { field: "obligations", op: "truthy" }),
    cl("rights", "This termination is without prejudice to all rights and claims accrued up to the termination date.", "یہ اختتام اختتامی تاریخ تک حاصل شدہ تمام حقوق و دعووں کے منافی نہیں۔"),
  ],
  demand: { en: "comply with your obligations stated above", ur: "اوپر بیان کردہ ذمہ داریاں پوری نہ کریں" },
});

const outstanding = notice({
  slug: "notice-outstanding-payments", name: { en: "Legal Notice for Outstanding Payments", ur: "واجب الادا رقوم کا قانونی نوٹس" },
  desc: ["Demand payment of unpaid invoices or bills for goods or services supplied.", "فراہم کردہ اشیاء یا خدمات کے غیر ادا شدہ انوائسز یا بلوں کی ادائیگی کا مطالبہ کریں۔"],
  sub: ["(OUTSTANDING PAYMENTS)", "(واجب الادا رقوم)"], detailsTitle: ["Invoices", "انوائسز"],
  fields: [
    { key: "supplied", section: "details", type: "text", required: true, label: bi("What was supplied", "کیا فراہم کیا گیا"), placeholder: "e.g. construction materials / IT services" },
    { key: "invoices", section: "details", type: "textarea", required: true, label: bi("Invoice numbers, dates and amounts", "انوائس نمبر، تاریخیں اور رقوم") },
    amount("total_due", "details", bi("Total outstanding (PKR)", "کل واجب الادا (روپے)")),
  ],
  clauses: [
    cl("supply", "That {{sender_name}} supplied {{supplied}} to you, which you received without objection.", "یہ کہ {{sender_name}} نے آپ کو {{supplied}} فراہم کیا، جو آپ نے بغیر اعتراض وصول کیا۔"),
    cl("invoices", "That the following invoices were raised and remain unpaid: {{invoices}}", "یہ کہ درج ذیل انوائسز جاری کیے گئے جو ابھی تک غیر ادا شدہ ہیں: {{invoices}}"),
    cl("total", `That an aggregate sum of ${rs("total_due").en} is outstanding and payable by you.`, `یہ کہ مجموعی طور پر ${rs("total_due").ur} آپ کے ذمے واجب الادا ہیں۔`),
    cl("demand", "You are called upon to pay the outstanding amount within {{days_to_comply}} days of receipt of this notice.", "آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر واجب الادا رقم ادا کریں۔"),
  ],
  demand: { en: "pay the outstanding amount", ur: "واجب الادا رقم ادا نہ کریں" },
});

const defamation = notice({
  slug: "notice-defamation", name: { en: "Legal Notice for Defamation", ur: "ہتکِ عزت کا قانونی نوٹس" },
  desc: ["Demand a retraction, apology and damages from someone who has published false and damaging statements about you.", "آپ کے بارے میں جھوٹے اور نقصان دہ بیانات شائع کرنے والے سے تردید، معافی اور ہرجانے کا مطالبہ کریں۔"],
  sub: ["(DEFAMATION)", "(ہتکِ عزت)"], detailsTitle: ["The statement", "بیان"],
  fields: [
    { key: "statement", section: "details", type: "textarea", required: true, validation: { minLength: 10 }, label: bi("What was said / published", "کیا کہا / شائع کیا گیا") },
    { key: "medium", section: "details", type: "text", required: true, label: bi("Where and when", "کہاں اور کب"), placeholder: "e.g. Facebook post on 3 November 2026; WhatsApp group messages" },
    { key: "falsity", section: "details", type: "textarea", required: true, label: bi("Why it is false", "یہ جھوٹ کیوں ہے") },
    { key: "harm", section: "details", type: "textarea", required: true, label: bi("Harm caused", "کیا نقصان ہوا") },
    { ...amount("damages", "details", bi("Damages claimed (PKR, optional)", "ہرجانے کا دعویٰ (روپے، اختیاری)"), false) },
  ],
  clauses: [
    cl("statement", "That you made / published the following statement concerning {{sender_name}} through {{medium}}: {{statement}}", "یہ کہ آپ نے {{medium}} کے ذریعے {{sender_name}} کے بارے میں درج ذیل بیان دیا / شائع کیا: {{statement}}"),
    cl("false", "That the statement is false and defamatory: {{falsity}}", "یہ کہ یہ بیان جھوٹا اور ہتک آمیز ہے: {{falsity}}"),
    cl("harm", "That it has caused serious harm to the reputation of {{sender_name}}: {{harm}}", "یہ کہ اس سے {{sender_name}} کی ساکھ کو شدید نقصان پہنچا: {{harm}}"),
    cl("demand", "You are called upon, within {{days_to_comply}} days of receipt of this notice, to remove the statement, publish an unconditional retraction and apology through the same medium, and refrain from repeating it.", "آپ سے مطالبہ کیا جاتا ہے کہ اس نوٹس کی وصولی کے {{days_to_comply}} دن کے اندر بیان ہٹائیں، اسی ذریعے سے غیر مشروط تردید اور معافی شائع کریں، اور اسے دوبارہ نہ دہرائیں۔"),
    cl("damages", `You are further called upon to pay damages of ${rs("damages").en}.`, `آپ سے مزید مطالبہ کیا جاتا ہے کہ ${rs("damages").ur} بطور ہرجانہ ادا کریں۔`, { field: "damages", op: "truthy" }),
  ],
  demand: { en: "comply with this notice", ur: "اس نوٹس کی تعمیل نہ کریں" },
  basisExtra: "Defamation Ordinance, 2002 (s. 8 requires notice to the defendant within 2 months of the publication coming to the plaintiff's notice, before filing a civil action — reviewing lawyer to confirm limitation and current provincial law, e.g. Punjab Defamation Act, 2024, if applicable); Pakistan Penal Code, 1860, ss. 499–500; Prevention of Electronic Crimes Act, 2016 for online content.",
});

export const NOTICES_2: LibraryTemplate[] = [breach, propertyDispute, termination, outstanding, defamation];
