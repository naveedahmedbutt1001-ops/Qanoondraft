"use client";
import { useMemo, useState } from "react";
import { toUrdu } from "@/lib/urdu/transliterate";

/** CNIC as people write it: 12345-1234567-1 */
const cnic = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join("-");
};

/**
 * The home page's live demo: type the details once and watch an affidavit fill in,
 * in English and Urdu, on a stamp-paper sheet. Names and places are written in Urdu
 * script by the same converter the documents use; numbers stay as typed.
 */
export function HeroDemo() {
  const [v, setV] = useState({ name: "Umar Baig", father: "Mirza Aslam Baig", id: "35202-1234567-1", city: "Gujranwala" });
  const ur = useMemo(() => ({ name: toUrdu(v.name), father: toUrdu(v.father), city: toUrdu(v.city) }), [v.name, v.father, v.city]);
  const field = (k: keyof typeof v, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="text-xs text-navy-100/75">{label}</span>
      <input value={v[k]} maxLength={60} onChange={(e) => setV({ ...v, [k]: k === "id" ? cnic(e.target.value) : e.target.value })}
        className="mt-1 h-10 w-full rounded-md border border-white/15 bg-white/[0.07] px-3 text-[15px] text-white outline-none placeholder:text-white/40 focus:border-gold-300 focus:bg-white/10"
        {...extra} />
    </label>
  );
  const blank = (s: string, fallback: string) => s.trim() || fallback;

  return (
    <div className="relative">
      <div className="rounded-2xl border border-white/10 bg-navy-950/60 p-4 sm:p-5">
        <p className="mb-3 text-sm text-navy-100/85">Try it: change the details</p>
        <div className="grid grid-cols-2 gap-3">
          {field("name", "Your name", { autoComplete: "off", "aria-label": "Your name" })}
          {field("father", "Father's name", { autoComplete: "off" })}
          {field("id", "CNIC", { inputMode: "numeric", dir: "ltr" })}
          {field("city", "City", { autoComplete: "off" })}
        </div>
      </div>

      {/* The document, on stamp paper: the stamp band at the top is where page 1 leaves space. */}
      <div aria-live="polite" className="relative -mt-2 ms-4 me-2 rotate-[0.6deg] rounded-sm bg-stamp text-ink shadow-[0_18px_40px_-12px_rgba(0,0,0,.55)] sm:ms-10">
        <div className="relative h-16 overflow-hidden border-b border-dashed border-navy-800/25
          [background-image:repeating-radial-gradient(circle_at_30%_120%,rgba(13,58,47,.09)_0_1px,transparent_1px_7px),repeating-linear-gradient(115deg,rgba(75,60,192,.06)_0_2px,transparent_2px_9px)]">
          <span className="absolute left-4 top-3 text-[10px] tracking-wide text-navy-800/70">Rs 100 stamp paper</span>
          <span className="absolute right-4 top-4 rounded-md border-2 border-gold-600/70 px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-gold-600/80 [transform:rotate(-8deg)]">
            ATTESTED
          </span>
        </div>
        <div className="px-5 pb-5 pt-4 font-doc text-[13px] leading-relaxed sm:px-7">
          <p className="text-center text-[13px] font-bold tracking-wide">AFFIDAVIT</p>
          <p className="mt-2 text-justify">
            I, <b>{blank(v.name, "______")}</b>, son of <b>{blank(v.father, "______")}</b>, holding CNIC No. <b dir="ltr">{blank(v.id, "_____-_______-_")}</b>, resident of <b>{blank(v.city, "______")}</b>, do hereby solemnly affirm and declare as under:
          </p>
          <hr className="my-3 border-navy-800/15" />
          <p lang="ur" dir="rtl" className="text-center text-[15px] font-bold leading-loose">بیانِ حلفی</p>
          <p lang="ur" dir="rtl" className="text-justify text-[15px] leading-[2.3]">
            میں، <b>{ur.name || "______"}</b> ولد <b>{ur.father || "______"}</b>، حامل شناختی کارڈ نمبر <b dir="ltr" className="font-doc text-[12px]">{blank(v.id, "_____-_______-_")}</b>، ساکن <b>{ur.city || "______"}</b>، حلفاً اقرار کرتا ہوں کہ:
          </p>
        </div>
      </div>
    </div>
  );
}
