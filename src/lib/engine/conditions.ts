import type { Condition, FormData, FieldValue, RepeatItem } from "./types";

/**
 * Resolve a field reference. Inside a repeating item, bare keys resolve
 * against the item first, then the document; "$root.key" forces the document.
 */
function lookup(field: string, data: FormData, item?: RepeatItem): FieldValue {
  if (field.startsWith("$root.")) return data[field.slice(6)] as FieldValue;
  if (item && field in item) return item[field];
  const v = data[field];
  return Array.isArray(v) ? (v.length as number) : (v as FieldValue);
}

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && v.length === 0);

export function evaluate(cond: Condition | undefined | null, data: FormData, item?: RepeatItem): boolean {
  if (!cond) return true;
  if ("all" in cond) return cond.all.every((c) => evaluate(c, data, item));
  if ("any" in cond) return cond.any.some((c) => evaluate(c, data, item));
  if ("not" in cond) return !evaluate(cond.not, data, item);

  const v = lookup(cond.field, data, item);
  switch (cond.op) {
    case "eq": return v === cond.value || String(v ?? "") === String(cond.value);
    case "neq": return !(v === cond.value || String(v ?? "") === String(cond.value));
    case "in": return cond.value.map(String).includes(String(v ?? ""));
    case "notIn": return !cond.value.map(String).includes(String(v ?? ""));
    case "gt": return Number(v) > cond.value;
    case "gte": return Number(v) >= cond.value;
    case "lt": return Number(v) < cond.value;
    case "lte": return Number(v) <= cond.value;
    case "truthy": return !isEmpty(v);
    case "falsy": return isEmpty(v);
  }
}

/** Every field key a condition reads; used by the admin builder to flag dangling references. */
export function referencedFields(cond: Condition | undefined | null, acc = new Set<string>()): Set<string> {
  if (!cond) return acc;
  if ("all" in cond) cond.all.forEach((c) => referencedFields(c, acc));
  else if ("any" in cond) cond.any.forEach((c) => referencedFields(c, acc));
  else if ("not" in cond) referencedFields(cond.not, acc);
  else acc.add(cond.field.replace(/^\$root\./, ""));
  return acc;
}
