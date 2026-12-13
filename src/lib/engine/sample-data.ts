import { evaluate } from "./conditions";
import type { FieldDef, FieldValue, FormData, RepeatItem, TemplateDefinition } from "./types";

/**
 * Plausible test answers for the builder's preview, so an admin can see every
 * clause rendered without filling the form. Fixed values keep previews stable.
 * Conditions are re-evaluated after each pass, so choosing an option that
 * reveals more fields fills those too.
 */
function sample(f: FieldDef, i = 0, fieldIndex = 0): FieldValue {
  i = i + fieldIndex;
  switch (f.type) {
    case "cnic": return `35202-${String(1234567 + i).padStart(7, "0")}-${(i + 1) % 10}`;
    case "phone": return "+923001234567";
    case "email": return "sample@example.com";
    case "date": return f.validation?.notPast ? "2030-12-31" : "2026-01-15";
    case "number": return f.validation?.min ?? 12;
    case "currency": return f.validation?.min ?? 50000;
    case "select": case "radio": return f.options?.[0]?.value;
    case "checkbox": return true;
    case "textarea": return `[Sample ${f.label.en.toLowerCase()}]`;
    default: return /name/i.test(f.key) ? `Sample Name ${i + 1}` : `[${f.label.en}]`;
  }
}

export function sampleData(tpl: TemplateDefinition, overrides: FormData = {}): FormData {
  const data: FormData = { ...overrides };
  for (let pass = 0; pass < 4; pass++) {
    for (const s of tpl.sections) {
      if (!evaluate(s.showWhen, data)) continue;
      if (s.repeat) {
        const items: RepeatItem[] = Array.isArray(data[s.key]) ? (data[s.key] as RepeatItem[]) : [];
        while (items.length < Math.max(1, s.repeat.min)) items.push({});
        items.forEach((item, i) => {
          tpl.fields.filter((f) => f.section === s.key && evaluate(f.showWhen, data, item))
            .forEach((f) => { if (item[f.key] === undefined) item[f.key] = sample(f, i, tpl.fields.indexOf(f)); });
        });
        data[s.key] = items;
      } else {
        tpl.fields.filter((f) => f.section === s.key && evaluate(f.showWhen, data))
          .forEach((f) => { if (data[f.key] === undefined) data[f.key] = sample(f, 0, tpl.fields.indexOf(f)); });
      }
    }
  }
  return data;
}
