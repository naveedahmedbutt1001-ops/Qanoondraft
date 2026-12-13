import { evaluate } from "./conditions";
import type {
  Bilingual, FieldDef, FormData, FieldValue, RepeatItem, TemplateDefinition, ValidationError,
} from "./types";

/* ------------------------------------------------------------------ */
/* Pakistani identifiers                                               */
/* ------------------------------------------------------------------ */

/** CNIC: 13 digits, conventionally written 12345-1234567-1. */
export function normalizeCnic(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  if (!/^\d{13}$/.test(digits)) return null;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

/** Mask for lists and logs: 12345-*******-1 */
export function maskCnic(cnic: string): string {
  const n = normalizeCnic(cnic);
  return n ? `${n.slice(0, 5)}-*******-${n.slice(-1)}` : "*****";
}

/**
 * Pakistani mobile numbers: 03XX-XXXXXXX, +923XXXXXXXXX or 00923XXXXXXXXX.
 * Normalised to E.164 (+923XXXXXXXXX).
 */
export function normalizePkMobile(input: string): string | null {
  const s = input.replace(/[\s()-]/g, "");
  const m = s.match(/^(?:\+92|0092|92|0)(3\d{9})$/);
  return m ? `+92${m[1]}` : null;
}

/** Strict ISO date (YYYY-MM-DD) that exists on the calendar. */
export function parseIsoDate(input: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

const msg = {
  required: (l: Bilingual): Bilingual => ({ en: `${l.en} is required.`, ur: `${l.ur} لازمی ہے۔` }),
  cnic: { en: "Enter a 13-digit CNIC, e.g. 35202-1234567-1.", ur: "13 ہندسوں کا شناختی کارڈ نمبر درج کریں، مثلاً 35202-1234567-1" },
  phone: { en: "Enter a Pakistani mobile number, e.g. 0300-1234567.", ur: "پاکستانی موبائل نمبر درج کریں، مثلاً 0300-1234567" },
  email: { en: "Enter a valid email address.", ur: "درست ای میل ایڈریس درج کریں۔" },
  date: { en: "Enter a valid date.", ur: "درست تاریخ درج کریں۔" },
  notFuture: { en: "This date cannot be in the future.", ur: "یہ تاریخ مستقبل کی نہیں ہو سکتی۔" },
  notPast: { en: "This date cannot be in the past.", ur: "یہ تاریخ ماضی کی نہیں ہو سکتی۔" },
  number: { en: "Enter a number.", ur: "عدد درج کریں۔" },
  option: { en: "Choose one of the listed options.", ur: "دیے گئے اختیارات میں سے ایک منتخب کریں۔" },
  minLength: (n: number): Bilingual => ({ en: `Enter at least ${n} characters.`, ur: `کم از کم ${n} حروف درج کریں۔` }),
  maxLength: (n: number): Bilingual => ({ en: `Enter no more than ${n} characters.`, ur: `${n} سے زیادہ حروف درج نہ کریں۔` }),
  min: (n: number): Bilingual => ({ en: `Must be at least ${n}.`, ur: `کم از کم ${n} ہونا چاہیے۔` }),
  max: (n: number): Bilingual => ({ en: `Must be at most ${n}.`, ur: `زیادہ سے زیادہ ${n} ہونا چاہیے۔` }),
  repeatMin: (n: number, l: Bilingual): Bilingual => ({ en: `Add at least ${n} ${l.en.toLowerCase()}(s).`, ur: `کم از کم ${n} ${l.ur} شامل کریں۔` }),
  repeatMax: (n: number, l: Bilingual): Bilingual => ({ en: `Add no more than ${n} ${l.en.toLowerCase()}(s).`, ur: `${n} سے زیادہ ${l.ur} شامل نہ کریں۔` }),
};

const blank = (v: FieldValue) => v === undefined || v === null || (typeof v === "string" && v.trim() === "") || v === false;

/**
 * Validate one value. Returns the normalised value (CNIC/phone formatting,
 * trimmed strings) or an error message.
 */
export function validateField(
  field: FieldDef, value: FieldValue, today: Date = new Date(),
): { value: FieldValue; error?: Bilingual } {
  if (blank(value)) return { value: field.type === "checkbox" ? false : undefined };
  const v = field.validation ?? {};
  const s = typeof value === "string" ? value.trim() : String(value);

  switch (field.type) {
    case "cnic": {
      const n = normalizeCnic(s);
      return n ? { value: n } : { value, error: msg.cnic };
    }
    case "phone": {
      const n = normalizePkMobile(s);
      return n ? { value: n } : { value, error: msg.phone };
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { value: s.toLowerCase() } : { value, error: msg.email };
    case "date": {
      const d = parseIsoDate(s);
      if (!d) return { value, error: msg.date };
      const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      if (v.notFuture && d.getTime() > t) return { value, error: msg.notFuture };
      if (v.notPast && d.getTime() < t) return { value, error: msg.notPast };
      return { value: s };
    }
    case "number":
    case "currency": {
      const n = Number(s.replace(/,/g, ""));
      if (!Number.isFinite(n)) return { value, error: msg.number };
      if (v.min !== undefined && n < v.min) return { value, error: msg.min(v.min) };
      if (v.max !== undefined && n > v.max) return { value, error: msg.max(v.max) };
      return { value: n };
    }
    case "select":
    case "radio":
      return field.options?.some((o) => o.value === s) ? { value: s } : { value, error: msg.option };
    case "checkbox":
      return { value: value === true || s === "true" };
    default: {
      if (v.minLength && s.length < v.minLength) return { value, error: msg.minLength(v.minLength) };
      if (v.maxLength && s.length > v.maxLength) return { value, error: msg.maxLength(v.maxLength) };
      if (v.pattern && !new RegExp(v.pattern).test(s)) return { value, error: v.patternMessage ?? msg.option };
      return { value: s };
    }
  }
}

/** Fields visible for the given data (optionally within one repeat item). */
export function visibleFields(tpl: TemplateDefinition, sectionKey: string, data: FormData, item?: RepeatItem) {
  return tpl.fields.filter((f) => f.section === sectionKey && evaluate(f.showWhen, data, item));
}

export function visibleSections(tpl: TemplateDefinition, data: FormData) {
  return tpl.sections.filter((s) => evaluate(s.showWhen, data));
}

/**
 * Validate a full submission (or only the given sections, for per-step
 * validation). Hidden fields are dropped from the cleaned output so stale
 * answers from a previous choice can never leak into the document.
 */
export function validateForm(
  tpl: TemplateDefinition, data: FormData, opts: { sections?: string[]; today?: Date } = {},
): { ok: boolean; errors: ValidationError[]; clean: FormData } {
  const errors: ValidationError[] = [];
  const clean: FormData = {};
  const today = opts.today ?? new Date();

  const checkOne = (f: FieldDef, raw: FieldValue, path: string, item?: RepeatItem) => {
    const req = f.required || (f.requiredWhen ? evaluate(f.requiredWhen, data, item) : false);
    if (req && blank(raw)) {
      errors.push({ path, message: msg.required(f.label) });
      return undefined;
    }
    const r = validateField(f, raw, today);
    if (r.error) errors.push({ path, message: r.error });
    return r.value;
  };

  for (const section of visibleSections(tpl, data)) {
    const validateThis = !opts.sections || opts.sections.includes(section.key);
    if (section.repeat) {
      const raw = data[section.key];
      const items = Array.isArray(raw) ? raw : [];
      if (validateThis) {
        if (items.length < section.repeat.min) errors.push({ path: section.key, message: msg.repeatMin(section.repeat.min, section.repeat.itemLabel) });
        if (items.length > section.repeat.max) errors.push({ path: section.key, message: msg.repeatMax(section.repeat.max, section.repeat.itemLabel) });
      }
      clean[section.key] = items.map((item, i) => {
        const out: RepeatItem = {};
        for (const f of visibleFields(tpl, section.key, data, item)) {
          out[f.key] = validateThis ? checkOne(f, item[f.key], `${section.key}.${i}.${f.key}`, item) : item[f.key];
        }
        return out;
      });
    } else {
      for (const f of visibleFields(tpl, section.key, data)) {
        const raw = data[f.key] as FieldValue;
        clean[f.key] = validateThis ? checkOne(f, raw, f.key) : raw;
      }
    }
  }
  // Urdu spellings the user confirmed travel with the answers (see urdu.ts).
  const ur = data["__ur"];
  if (Array.isArray(ur) && ur[0] && typeof ur[0] === "object") {
    clean["__ur"] = [Object.fromEntries(Object.entries(ur[0]).filter(([k, v]) => typeof v === "string" && k.length <= 120 && (v as string).length <= 2000))];
  }
  return { ok: errors.length === 0, errors, clean };
}
