import { evaluate } from "./conditions";
import { urduFor } from "./urdu";
import type {
  DocumentBlock, DocumentModel, FieldDef, FormData, FieldValue, Lang, RepeatItem, TemplateDefinition,
} from "./types";

/**
 * Deterministic template assembly. No AI, no translation: each clause's
 * approved text for the chosen language is used verbatim, with only
 * {{placeholders}} replaced by the user's validated answers.
 *
 * Placeholder syntax:
 *   {{key}}            value (select/radio values print their option label)
 *   {{key|date}}       ISO date -> long localised date
 *   {{key|upper}}      upper-case (English)
 *   {{key|amount}}     number with thousands separators
 *   {{key?}}           optional: empty string when missing
 *   {{$index}}         1-based index inside a repeatOver clause
 *   {{$count:group}}   number of items in a repeating section
 */

export class MissingValueError extends Error {
  constructor(public readonly keys: string[], public readonly clauseKey: string) {
    super(`Missing values for ${keys.join(", ")} in clause "${clauseKey}"`);
  }
}

/* Rupee amounts in words, South Asian grouping (thousand, lakh, crore). */
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ""}`;
  return [h ? `${ONES[h]} Hundred` : "", rest].filter(Boolean).join(" ");
}
export function amountInWords(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "";
  let n = Math.floor(value);
  if (n === 0) return "Rupees Zero only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000); n %= 10_000_000;
  const lakh = Math.floor(n / 100_000); n %= 100_000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? amountInWords(crore).replace(/^Rupees | only$/g, "") : below1000(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  return `Rupees ${parts.join(" ")} only`;
}

const URDU_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
export const toUrduDigits = (s: string) => s.replace(/\d/g, (d) => URDU_DIGITS[+d]);

export function formatDate(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-PK", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(date);
}

function formatValue(field: FieldDef | undefined, value: FieldValue, filter: string | undefined, lang: Lang): string {
  if (value === undefined || value === null || value === "") return "";
  if (filter === "date" && typeof value === "string") return formatDate(value, lang);
  if (filter === "amount") return new Intl.NumberFormat("en-PK").format(Number(value));
  if (filter === "words") return amountInWords(Number(value));
  if (filter === "upper") return String(value).toUpperCase();
  // CNICs and phone numbers must never break across lines at their hyphens:
  // WORD JOINER (U+2060) is invisible and forbids a line break.
  if (field?.type === "cnic" || field?.type === "phone") return String(value).replace(/-/g, "\u2060-\u2060");
  if (field?.options) {
    const opt = field.options.find((o) => o.value === String(value));
    if (opt) return opt.label[lang];
  }
  if (typeof value === "boolean") return value ? (lang === "ur" ? "ہاں" : "Yes") : (lang === "ur" ? "نہیں" : "No");
  return String(value);
}

const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
/**
 * In right-to-left text, a value with no Arabic-script letters (CNIC, phone,
 * an English name or address) is wrapped in LEFT-TO-RIGHT EMBEDDING ... POP
 * DIRECTIONAL FORMATTING. Without it the bidi algorithm reorders
 * "35202-1234567-1" as "1-1234567-35202" and moves trailing punctuation.
 * LRE/PDF (rather than the newer isolates) is used because Word, LibreOffice
 * and Chromium all honour it.
 */
export function isolateLtr(text: string): string {
  if (!text || ARABIC_SCRIPT.test(text)) return text;
  return `‪${text}‬`;
}

const TOKEN =/\{\{\s*(\$?[a-zA-Z_][\w:.]*)(\?)?\s*(?:\|\s*([a-z]+)\s*)?\}\}/g;

/** In Urdu text, keep embedded Latin codes ("45-B", "F-7/2") in their typed order. */
function isolateCodes(text: string): string {
  return text.replace(/[A-Za-z0-9]+(?:[-/.][A-Za-z0-9]+)*/g, (m) => (/[A-Za-z]|[-/]/.test(m) ? `\u202A${m}\u202C` : m));
}

export function interpolate(
  body: string, tpl: TemplateDefinition, data: FormData, lang: Lang, clauseKey: string,
  item?: RepeatItem, index?: number, repeatKey?: string,
): string {
  const missing: string[] = [];
  const fieldsByKey = new Map(tpl.fields.map((f) => [f.key, f]));
  const out = body.replace(TOKEN, (_m, key: string, optional: string | undefined, filter: string | undefined) => {
    if (key === "$index") return String((index ?? 0) + 1);
    if (key.startsWith("$count:")) {
      const arr = data[key.slice(7)];
      return String(Array.isArray(arr) ? arr.length : 0);
    }
    const inItem = !!item && key in item;
    const value = inItem ? item![key] : (data[key] as FieldValue);
    const field = fieldsByKey.get(key);
    let text = formatValue(field, value, filter, lang);
    if (!text && !optional) missing.push(key);
    // Urdu documents: names, addresses and other typed text in Urdu script (numbers/CNICs untouched).
    if (lang === "ur" && text && (!filter || filter === "upper") && typeof value === "string") {
      const path = inItem && repeatKey ? `${repeatKey}.${index}.${key}` : key;
      const ur = urduFor(data, path, field, value);
      if (ur !== value) return isolateCodes(ur);
    }
    return lang === "ur" ? isolateLtr(text) : text;
  });
  if (missing.length) throw new MissingValueError(missing, clauseKey);
  return out.replace(/[ \t]{2,}/g, " ").trim();
}

const FOOTER_UNREVIEWED: Record<Lang, string> = {
  en: "DRAFT — prepared with automated drafting assistance and NOT reviewed by a lawyer on the platform's behalf. Have it reviewed by your own advocate before signing, stamping, registering or filing.",
  ur: "مسودہ — خودکار ڈرافٹنگ معاونت سے تیار شدہ، پلیٹ فارم کی جانب سے کسی وکیل نے اس کا جائزہ نہیں لیا۔ دستخط، اسٹامپ، رجسٹریشن یا عدالت میں جمع کرانے سے پہلے اپنے وکیل سے جائزہ لازماً کروائیں۔",
};
const FOOTER: Record<Lang, string> = {
  en: "Draft prepared with automated drafting assistance. Review by a qualified legal professional is recommended before signing, submission or registration.",
  ur: "یہ مسودہ خودکار ڈرافٹنگ معاونت سے تیار کیا گیا ہے۔ دستخط، جمع کرانے یا رجسٹریشن سے پہلے کسی مستند قانونی ماہر سے جائزہ لینے کی سفارش کی جاتی ہے۔",
};
const WATERMARK: Record<Lang, string> = {
  en: "SAMPLE — NOT LEGALLY REVIEWED — DO NOT USE",
  ur: "نمونہ — قانونی جائزہ شدہ نہیں — استعمال نہ کریں",
};

export function assemble(
  tpl: TemplateDefinition, data: FormData, lang: Lang, now: Date = new Date(),
): DocumentModel {
  if (!tpl.languages.includes(lang)) throw new Error(`Template version ${tpl.versionId} has no approved ${lang} text`);

  const blocks: DocumentBlock[] = [];
  let n = 0;
  for (const clause of tpl.clauses) {
    if (!evaluate(clause.includeWhen, data)) continue;
    const body = clause.body[lang];
    if (body === undefined) throw new Error(`Clause "${clause.key}" has no ${lang} translation`);

    const emit = (text: string) => {
      const numbered = clause.numbered ?? clause.kind === "clause";
      blocks.push({ kind: clause.kind, text, number: numbered ? ++n : undefined });
    };

    if (clause.repeatOver) {
      const items = data[clause.repeatOver];
      (Array.isArray(items) ? items : []).forEach((item, i) => {
        emit(interpolate(body, tpl, data, lang, clause.key, item, i, clause.repeatOver));
      });
    } else {
      emit(interpolate(body, tpl, data, lang, clause.key));
    }
  }

  const title = blocks.find((b) => b.kind === "title")?.text ?? tpl.documentName[lang];
  return {
    lang,
    dir: lang === "ur" ? "rtl" : "ltr",
    title,
    blocks,
    watermark: tpl.isPlaceholder ? WATERMARK[lang] : undefined,
    footerNote: tpl.reviewBasis === "user_lawyer" ? FOOTER_UNREVIEWED[lang] : FOOTER[lang],
    meta: {
      versionId: tpl.versionId,
      versionNumber: tpl.versionNumber,
      jurisdiction: tpl.jurisdiction,
      generatedAt: now.toISOString(),
    },
  };
}

/** Document-specific warnings shown before generation. */
export function formalityWarnings(tpl: TemplateDefinition, lang: Lang): string[] {
  const f = tpl.formalities;
  const t = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const w: string[] = [];
  if (f.stampPaper) w.push(t("This document is normally executed on stamp paper of the value required in your province.", "یہ دستاویز عموماً آپ کے صوبے میں مقررہ مالیت کے اسٹامپ پیپر پر تحریر کی جاتی ہے۔"));
  if (f.notarization) w.push(t("This document may need to be notarised.", "اس دستاویز کی نوٹری تصدیق درکار ہو سکتی ہے۔"));
  if (f.attestation) w.push(t("This document may need attestation by an authorised officer.", "اس دستاویز کی مجاز افسر سے تصدیق درکار ہو سکتی ہے۔"));
  if (f.registration) w.push(t("This document may need to be registered with the Sub-Registrar.", "اس دستاویز کی سب رجسٹرار کے پاس رجسٹریشن درکار ہو سکتی ہے۔"));
  if (f.witnesses) w.push(t(`Signatures of ${f.witnesses} witnesses are required; witnesses should verify identities in person.`, `${f.witnesses} گواہوں کے دستخط درکار ہیں؛ گواہ شناخت کی ذاتی طور پر تصدیق کریں۔`));
  if (f.courtFiling) w.push(t("This is a court filing. Court rules, formats and fees vary; confirm with the relevant court or your advocate.", "یہ عدالت میں جمع کرانے کی دستاویز ہے۔ عدالتی قواعد، فارمیٹ اور فیس مختلف ہوتی ہیں؛ متعلقہ عدالت یا اپنے وکیل سے تصدیق کریں۔"));
  if (f.lawyerReview !== false) w.push(t("Have a qualified lawyer review the draft before you sign or use it.", "دستخط یا استعمال سے پہلے مسودے کا کسی مستند وکیل سے جائزہ لیں۔"));
  return w;
}
