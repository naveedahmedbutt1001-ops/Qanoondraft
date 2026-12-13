"use client";
import { Languages, RotateCcw } from "lucide-react";
import type { Lang, UrduCandidate } from "@/lib/engine";
import { cn } from "@/lib/utils";

const T = {
  en: {
    title: "Urdu spelling of your details",
    intro: "In the Urdu document, names, addresses and other details you typed in English are written in Urdu script. We converted them automatically — please check each one and correct it if needed. Numbers, CNIC and phone numbers stay exactly as you typed them.",
    typed: "You typed", urdu: "In the Urdu document", reset: "Use automatic spelling", sentence: "This looks like a sentence. Please write it in Urdu here, otherwise it will appear in English.",
    edited: "Your spelling",
  },
  ur: {
    title: "آپ کی تفصیلات کا اردو املا",
    intro: "اردو دستاویز میں انگریزی میں لکھے گئے نام، پتے اور دیگر تفصیلات اردو رسم الخط میں لکھی جائیں گی۔ ہم نے انہیں خودکار طور پر تبدیل کیا ہے — براہ کرم ہر ایک کو چیک کریں اور ضرورت ہو تو درست کریں۔ نمبر، شناختی کارڈ اور فون نمبر ویسے ہی رہیں گے جیسے آپ نے لکھے۔",
    typed: "آپ نے لکھا", urdu: "اردو دستاویز میں", reset: "خودکار املا استعمال کریں", sentence: "یہ ایک جملہ معلوم ہوتا ہے۔ براہ کرم اسے یہاں اردو میں لکھیں، ورنہ یہ انگریزی میں آئے گا۔",
    edited: "آپ کا املا",
  },
};

export function UrduSpellings({ items, lang, onChange }: {
  items: UrduCandidate[]; lang: Lang; onChange: (path: string, urdu: string | null, english: string) => void;
}) {
  const t = T[lang];
  if (!items.length) return null;
  return (
    <section aria-labelledby="ur-spell" className="rounded-[var(--radius-card)] border border-gold-500/40 bg-white p-5 shadow-[var(--shadow-card)]">
      <h3 id="ur-spell" className="flex items-center gap-2 font-semibold text-navy-900"><Languages className="size-4 text-gold-600" />{t.title}</h3>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4 px-1 text-xs font-semibold uppercase tracking-wide text-muted sm:grid">
        <span>{t.typed}</span><span>{t.urdu}</span>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {items.map((c) => (
          <li key={c.path} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-start sm:gap-4">
            <div className="min-w-0">
              <p className="text-xs text-muted">{c.itemLabel ? `${c.itemLabel[lang]} · ` : ""}{c.field.label[lang]}</p>
              <p dir="ltr" lang="en" className="break-words text-sm text-ink">{c.english}</p>
            </div>
            <div>
              {c.sentence ? (
                <textarea dir="rtl" lang="ur" rows={3} defaultValue={c.urdu} aria-label={`${c.field.label[lang]} — ${t.urdu}`}
                  onBlur={(e) => onChange(c.path, e.target.value || null, c.english)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 font-urdu text-base leading-loose focus:outline-none focus:ring-2 focus:ring-gold-500" />
              ) : (
                <input dir="rtl" lang="ur" key={c.urdu} defaultValue={c.urdu} aria-label={`${c.field.label[lang]} — ${t.urdu}`}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== c.urdu) onChange(c.path, v || null, c.english); }}
                  className={cn("h-11 w-full rounded-lg border bg-white px-3 font-urdu text-base focus:outline-none focus:ring-2 focus:ring-gold-500", c.edited ? "border-gold-500" : "border-line")} />
              )}
              <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                {c.sentence ? <span className="text-amber-800">{t.sentence}</span> : c.edited ? <span className="text-gold-600">{t.edited}</span> : <span />}
                {c.edited && (
                  <button type="button" onClick={() => onChange(c.path, null, c.english)} className="inline-flex items-center gap-1 text-navy-800 hover:underline">
                    <RotateCcw className="size-3" />{t.reset}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
