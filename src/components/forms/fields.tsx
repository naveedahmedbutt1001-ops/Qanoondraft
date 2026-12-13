"use client";
import type { Bilingual, FieldDef, FieldValue, Lang } from "@/lib/engine";
import { cn } from "@/lib/utils";

const inputCls =
  "w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-muted/60 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-100 aria-[invalid=true]:border-red-500";

/** Live formatting while typing: 3520212345671 -> 35202-1234567-1 */
export function formatCnicInput(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 13);
  if (d.length <= 5) return d;
  if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
}

export function FieldInput({ field, value, onChange, error, lang, idPrefix = "" }: {
  field: FieldDef; value: FieldValue; onChange: (v: FieldValue) => void; error?: Bilingual; lang: Lang; idPrefix?: string;
}) {
  const id = `${idPrefix}${field.key}`;
  const label = field.label[lang];
  const help = field.help?.[lang];
  const describedBy = error || help ? `${id}-msg` : undefined;
  const str = value === undefined || value === null ? "" : String(value);
  const common = { id, name: id, "aria-invalid": !!error, "aria-describedby": describedBy, "aria-required": !!field.required };

  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = <textarea {...common} rows={4} value={str} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "py-2.5")} placeholder={field.placeholder} />;
      break;
    case "select":
      control = (
        <select {...common} value={str} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-11")}>
          <option value="">{lang === "ur" ? "منتخب کریں" : "Select…"}</option>
          {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}
        </select>
      );
      break;
    case "radio":
      control = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
          {field.options?.map((o) => {
            const on = str === o.value;
            return (
              <label key={o.value} className={cn("cursor-pointer rounded-lg border px-4 py-2.5 text-sm transition",
                on ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white hover:border-navy-700")}>
                <input type="radio" className="sr-only" name={id} value={o.value} checked={on} onChange={() => onChange(o.value)} />
                {o.label[lang]}
              </label>
            );
          })}
        </div>
      );
      break;
    case "checkbox":
      control = (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" {...common} checked={value === true} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-navy-900" />
          <span>{label}</span>
        </label>
      );
      break;
    case "cnic":
      control = <input {...common} inputMode="numeric" autoComplete="off" placeholder="35202-1234567-1" value={str}
        onChange={(e) => onChange(formatCnicInput(e.target.value))} className={cn(inputCls, "h-11 font-mono tracking-wide")} dir="ltr" />;
      break;
    case "phone":
      control = <input {...common} type="tel" inputMode="tel" autoComplete="tel" placeholder="0300-1234567" value={str}
        onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-11")} dir="ltr" />;
      break;
    case "date":
      control = <input {...common} type="date" value={str} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-11")} dir="ltr" />;
      break;
    case "number":
    case "currency":
      control = (
        <div className="relative">
          {field.type === "currency" && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">PKR</span>}
          <input {...common} inputMode="decimal" value={str} onChange={(e) => onChange(e.target.value)}
            className={cn(inputCls, "h-11", field.type === "currency" && "pl-12")} dir="ltr" />
        </div>
      );
      break;
    case "email":
      control = <input {...common} type="email" autoComplete="email" value={str} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-11")} dir="ltr" />;
      break;
    default:
      control = <input {...common} type="text" value={str} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "h-11")} placeholder={field.placeholder} />;
  }

  return (
    <div className={cn(field.type === "textarea" && "sm:col-span-2")}>
      {field.type !== "checkbox" && (
        <label id={`${id}-label`} htmlFor={field.type === "radio" ? undefined : id} className="mb-1.5 block text-sm font-medium text-ink">
          {label}{field.required && <span className="text-red-600" aria-hidden> *</span>}
        </label>
      )}
      {control}
      {(error || help) && (
        <p id={`${id}-msg`} className={cn("mt-1 text-xs", error ? "text-red-600" : "text-muted")}>{error ? error[lang] : help}</p>
      )}
    </div>
  );
}
