/**
 * DEVELOPMENT SAMPLE ONLY — NOT LEGALLY REVIEWED.
 *
 * These definitions exist to exercise the form engine, conditional logic and
 * EN/UR rendering. Their wording is deliberately plain and contains no
 * statutory references. They are flagged isPlaceholder, which the database
 * refuses to approve or publish, and every output is watermarked.
 * Real templates are authored in the admin portal and approved by a legal
 * reviewer.
 */
import type { ClauseDef, FieldDef, SectionDef, TemplateDefinition } from "../types";

const bi = (en: string, ur: string) => ({ en, ur });

const PROVINCES = [
  { value: "punjab", label: bi("Punjab", "پنجاب") },
  { value: "sindh", label: bi("Sindh", "سندھ") },
  { value: "kpk", label: bi("Khyber Pakhtunkhwa", "خیبر پختونخوا") },
  { value: "balochistan", label: bi("Balochistan", "بلوچستان") },
  { value: "ict", label: bi("Islamabad Capital Territory", "اسلام آباد وفاقی دارالحکومت") },
];

const partySection = (prefix: "principal" | "attorney"): FieldDef[] => [
  { key: `${prefix}_name`, section: prefix, type: "text", required: true, label: bi("Full name", "پورا نام"), validation: { minLength: 3, maxLength: 120 } },
  { key: `${prefix}_parent`, section: prefix, type: "text", required: true, label: bi("Father's / husband's name", "والد / شوہر کا نام") },
  { key: `${prefix}_cnic`, section: prefix, type: "cnic", required: true, sensitive: true, label: bi("CNIC number", "شناختی کارڈ نمبر") },
  { key: `${prefix}_address`, section: prefix, type: "textarea", required: true, label: bi("Residential address", "رہائشی پتہ") },
  { key: `${prefix}_mobile`, section: prefix, type: "phone", required: prefix === "principal", label: bi("Mobile number", "موبائل نمبر") },
];

const sharedSections: SectionDef[] = [
  { key: "principal", title: bi("Principal", "موکل") },
  { key: "attorney", title: bi("Attorney", "مختار") },
  { key: "powers", title: bi("Powers and authorisation", "اختیارات") },
  { key: "witnesses", title: bi("Witnesses", "گواہان"), repeat: { min: 2, max: 4, itemLabel: bi("Witness", "گواہ") } },
  { key: "execution", title: bi("Execution details", "تکمیل کی تفصیلات") },
];

const sharedFields: FieldDef[] = [
  ...partySection("principal"),
  { key: "principal_passport", section: "principal", type: "text", label: bi("Passport number (optional)", "پاسپورٹ نمبر (اختیاری)"), sensitive: true },
  ...partySection("attorney"),
  { key: "relationship", section: "attorney", type: "text", required: true, label: bi("Relationship with principal", "موکل سے رشتہ") },
  { key: "witness_name", section: "witnesses", type: "text", required: true, label: bi("Name", "نام") },
  { key: "witness_cnic", section: "witnesses", type: "cnic", required: true, sensitive: true, label: bi("CNIC", "شناختی کارڈ") },
  { key: "witness_address", section: "witnesses", type: "text", required: true, label: bi("Address", "پتہ") },
  { key: "city", section: "execution", type: "text", required: true, label: bi("City", "شہر") },
  { key: "province", section: "execution", type: "select", required: true, label: bi("Province / territory", "صوبہ / علاقہ"), options: PROVINCES },
  { key: "execution_date", section: "execution", type: "date", required: true, validation: { notFuture: true }, label: bi("Execution date", "تاریخ تکمیل") },
];

const parties: ClauseDef = {
  key: "parties", kind: "preamble", numbered: false,
  body: {
    en: "I, {{principal_name}}, son/daughter/wife of {{principal_parent}}, holding CNIC No. {{principal_cnic}}, resident of {{principal_address}} (the \"Principal\"), hereby appoint {{attorney_name}}, son/daughter/wife of {{attorney_parent}}, holding CNIC No. {{attorney_cnic}}, resident of {{attorney_address}}, my {{relationship}} (the \"Attorney\"), to act in my name as set out below.",
    ur: "میں، {{principal_name}} ولد/بنت/زوجہ {{principal_parent}}، شناختی کارڈ نمبر {{principal_cnic}}، ساکن {{principal_address}} (\"موکل\")، بذریعہ ہذا {{attorney_name}} ولد/بنت/زوجہ {{attorney_parent}}، شناختی کارڈ نمبر {{attorney_cnic}}، ساکن {{attorney_address}}، جو میرے {{relationship}} ہیں (\"مختار\")، کو درج ذیل امور میں اپنی جانب سے کام کرنے کے لیے مقرر کرتا/کرتی ہوں۔",
  },
};

const closing: ClauseDef[] = [
  { key: "ratify", kind: "clause", body: {
    en: "I undertake to accept as my own every act lawfully done by the Attorney within the authority given in this instrument.",
    ur: "میں اقرار کرتا/کرتی ہوں کہ اس دستاویز میں دیے گئے اختیار کے اندر مختار کا ہر جائز عمل میرا اپنا عمل تصور ہوگا۔",
  } },
  { key: "signed", kind: "signature_block", body: {
    en: "Signed at {{city}}, {{province}} on {{execution_date|date}}.\n\n______________________\nPRINCIPAL: {{principal_name}}\nCNIC: {{principal_cnic}}\n\n______________________\nACCEPTED BY ATTORNEY: {{attorney_name}}\nCNIC: {{attorney_cnic}}",
    ur: "مقام {{city}}، {{province}}، بتاریخ {{execution_date|date}} دستخط کیے گئے۔\n\n______________________\nموکل: {{principal_name}}\nشناختی کارڈ: {{principal_cnic}}\n\n______________________\nقبول کنندہ مختار: {{attorney_name}}\nشناختی کارڈ: {{attorney_cnic}}",
  } },
  { key: "witness", kind: "witness_block", repeatOver: "witnesses", body: {
    en: "WITNESS {{$index}}\n______________________\nName: {{witness_name}}\nCNIC: {{witness_cnic}}\nAddress: {{witness_address}}",
    ur: "گواہ نمبر {{$index}}\n______________________\nنام: {{witness_name}}\nشناختی کارڈ: {{witness_cnic}}\nپتہ: {{witness_address}}",
  } },
];

/* -------------------------- Special variant -------------------------- */

export const specialPoaSample: TemplateDefinition = {
  versionId: "sample-special-poa-v1",
  versionNumber: 1,
  documentName: bi("Special Power of Attorney", "خصوصی مختار نامہ"),
  variantName: bi("Special", "خصوصی"),
  jurisdiction: "punjab",
  languages: ["en", "ur"],
  isPlaceholder: true,
  legalReview: null,
  formalities: { stampPaper: true, notarization: true, witnesses: 2, lawyerReview: true },
  sections: sharedSections,
  fields: [
    ...sharedFields,
    { key: "purpose", section: "powers", type: "select", required: true, label: bi("Purpose", "مقصد"), options: [
      { value: "property", label: bi("A specific property matter", "مخصوص جائیداد کا معاملہ") },
      { value: "bank", label: bi("A specific bank account", "مخصوص بینک اکاؤنٹ") },
      { value: "other", label: bi("Another specific matter", "دیگر مخصوص معاملہ") },
    ] },
    { key: "property_description", section: "powers", type: "textarea", label: bi("Property description (location, khasra/plot no.)", "جائیداد کی تفصیل (مقام، خسرہ/پلاٹ نمبر)"),
      showWhen: { field: "purpose", op: "eq", value: "property" }, requiredWhen: { field: "purpose", op: "eq", value: "property" } },
    { key: "bank_details", section: "powers", type: "text", label: bi("Bank and branch", "بینک اور برانچ"),
      showWhen: { field: "purpose", op: "eq", value: "bank" }, requiredWhen: { field: "purpose", op: "eq", value: "bank" } },
    { key: "powers_granted", section: "powers", type: "textarea", required: true, label: bi("Acts the attorney may do", "وہ امور جو مختار انجام دے سکتا ہے"), validation: { minLength: 10 } },
    { key: "limitations", section: "powers", type: "textarea", label: bi("Limitations (optional)", "حدود (اختیاری)") },
    { key: "duration", section: "powers", type: "radio", required: true, label: bi("Duration", "مدت"), options: [
      { value: "until_revoked", label: bi("Until revoked", "منسوخی تک") },
      { value: "fixed", label: bi("Until a fixed date", "مقررہ تاریخ تک") },
    ] },
    { key: "end_date", section: "powers", type: "date", label: bi("End date", "اختتامی تاریخ"), validation: { notPast: true },
      showWhen: { field: "duration", op: "eq", value: "fixed" }, requiredWhen: { field: "duration", op: "eq", value: "fixed" } },
  ],
  clauses: [
    { key: "title", kind: "title", body: { en: "Special Power of Attorney", ur: "خصوصی مختار نامہ" } },
    parties,
    { key: "scope_property", kind: "clause", includeWhen: { field: "purpose", op: "eq", value: "property" }, body: {
      en: "This power of attorney concerns only the following property: {{property_description}}.",
      ur: "یہ مختار نامہ صرف درج ذیل جائیداد سے متعلق ہے: {{property_description}}۔",
    } },
    { key: "scope_bank", kind: "clause", includeWhen: { field: "purpose", op: "eq", value: "bank" }, body: {
      en: "This power of attorney concerns only my account(s) with {{bank_details}}.",
      ur: "یہ مختار نامہ صرف {{bank_details}} میں میرے اکاؤنٹ/اکاؤنٹس سے متعلق ہے۔",
    } },
    { key: "powers", kind: "clause", body: {
      en: "The Attorney may do the following acts on my behalf and no others: {{powers_granted}}",
      ur: "مختار میری جانب سے صرف درج ذیل امور انجام دے سکتا ہے، ان کے علاوہ کوئی نہیں: {{powers_granted}}",
    } },
    { key: "limits", kind: "clause", includeWhen: { field: "limitations", op: "truthy" }, body: {
      en: "The authority of the Attorney is subject to these limitations: {{limitations}}",
      ur: "مختار کا اختیار ان حدود کے تابع ہے: {{limitations}}",
    } },
    { key: "term_fixed", kind: "clause", includeWhen: { field: "duration", op: "eq", value: "fixed" }, body: {
      en: "This power of attorney remains in force until {{end_date|date}}, unless I revoke it earlier in writing.",
      ur: "یہ مختار نامہ {{end_date|date}} تک نافذ رہے گا، الا یہ کہ میں اسے پہلے تحریری طور پر منسوخ کر دوں۔",
    } },
    { key: "term_open", kind: "clause", includeWhen: { field: "duration", op: "eq", value: "until_revoked" }, body: {
      en: "This power of attorney remains in force until I revoke it in writing.",
      ur: "یہ مختار نامہ میری تحریری منسوخی تک نافذ رہے گا۔",
    } },
    ...closing,
  ],
};

/* -------------------------- General variant -------------------------- */

export const generalPoaSample: TemplateDefinition = {
  ...specialPoaSample,
  versionId: "sample-general-poa-v1",
  documentName: bi("General Power of Attorney", "عام مختار نامہ"),
  variantName: bi("General", "عام"),
  fields: [
    ...sharedFields,
    { key: "excluded_matters", section: "powers", type: "textarea", label: bi("Matters excluded from the attorney's authority (optional)", "وہ امور جو مختار کے اختیار سے خارج ہیں (اختیاری)") },
  ],
  clauses: [
    { key: "title", kind: "title", body: { en: "General Power of Attorney", ur: "عام مختار نامہ" } },
    parties,
    { key: "general", kind: "clause", body: {
      en: "The Attorney may manage my affairs generally and act for me in all matters that I may lawfully delegate.",
      ur: "مختار میرے معاملات کا عمومی انتظام کر سکتا ہے اور ان تمام امور میں میری نمائندگی کر سکتا ہے جو میں قانوناً تفویض کر سکتا/سکتی ہوں۔",
    } },
    { key: "excluded", kind: "clause", includeWhen: { field: "excluded_matters", op: "truthy" }, body: {
      en: "The following matters are excluded from this authority: {{excluded_matters}}",
      ur: "درج ذیل امور اس اختیار سے خارج ہیں: {{excluded_matters}}",
    } },
    { key: "revocable", kind: "clause", body: {
      en: "I may revoke this power of attorney at any time by notice in writing.",
      ur: "میں کسی بھی وقت تحریری اطلاع کے ذریعے یہ مختار نامہ منسوخ کر سکتا/سکتی ہوں۔",
    } },
    ...closing,
  ],
};
