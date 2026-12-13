"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, Check, ChevronLeft, ChevronRight, Eye, FileDown, Loader2, Pencil, Plus, Save, ShieldCheck, Trash2, X,
} from "lucide-react";
import {
  assemble, formalityWarnings, formatDate, urduCandidates, validateForm, visibleFields, visibleSections, withUrdu,
  type Bilingual, type FieldValue, type FormData, type Lang, type RepeatItem, type TemplateDefinition, type ValidationError,
} from "@/lib/engine";
import { renderHtml } from "@/lib/engine/render/html";
import { FieldInput } from "./fields";
import { UrduSpellings } from "./urdu-spellings";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Def = TemplateDefinition & { documentId: string };
type GenerateResult =
  | { ok: true; documentIds: string[] }
  | { ok: false; reason: string; errors?: ValidationError[]; message?: string };

export interface FormWizardProps {
  definition: Def;
  initialData: FormData;
  initialStep: number;
  draftId: string | null;
  needsDisclaimer: boolean;
  disclaimer: string;
  uiLang: Lang;
  saveDraft: (i: { draftId: string | null; versionId: string; documentId: string; title: string; data: FormData; step: number }) => Promise<{ draftId?: string; error?: string }>;
  generate: (i: { versionId: string; data: FormData; languages: Lang[]; draftId: string | null; acceptDisclaimer: boolean }) => Promise<GenerateResult>;
}

const T = {
  en: { step: "Step", of: "of", back: "Back", next: "Next", review: "Review", saved: "Draft saved", saving: "Saving…", unsaved: "Not saved yet",
    saveExit: "Save & exit", edit: "Edit", add: "Add", remove: "Remove", language: "Download language", english: "English", urdu: "Urdu",
    both: "Generate each selected language as a separate document.", preview: "Preview draft", hidePreview: "Hide preview",
    generate: "Generate document", fixErrors: "Please fix the highlighted fields.", reviewTitle: "Review your answers",
    reviewIntro: "Check every detail carefully. You can go back to any section before generating.", needs: "Before you sign",
    ack: "I have read and accept this disclaimer.", empty: "—", reviewed: "Legally reviewed template", placeholder: "DEVELOPMENT SAMPLE — not legally reviewed",
    labels: "Form language", userLawyer: "Drafting template — have your own lawyer review the result before signing", notEntitled: "Your subscription isn't active. Renew to generate documents.", generating: "Generating…" },
  ur: { step: "مرحلہ", of: "از", back: "واپس", next: "آگے", review: "جائزہ", saved: "مسودہ محفوظ", saving: "محفوظ ہو رہا ہے…", unsaved: "ابھی محفوظ نہیں",
    saveExit: "محفوظ کریں اور باہر جائیں", edit: "ترمیم", add: "شامل کریں", remove: "ہٹائیں", language: "دستاویز کی زبان", english: "انگریزی", urdu: "اردو",
    both: "ہر منتخب زبان کی الگ دستاویز تیار ہوگی۔", preview: "مسودہ دیکھیں", hidePreview: "پیش منظر بند کریں",
    generate: "دستاویز تیار کریں", fixErrors: "براہ کرم نشان زدہ خانے درست کریں۔", reviewTitle: "اپنے جوابات کا جائزہ لیں",
    reviewIntro: "ہر تفصیل غور سے دیکھیں۔ تیاری سے پہلے آپ کسی بھی حصے میں واپس جا سکتے ہیں۔", needs: "دستخط سے پہلے",
    ack: "میں نے یہ اعلانِ دستبرداری پڑھ لیا ہے اور قبول کرتا/کرتی ہوں۔", empty: "—", reviewed: "قانونی جائزہ شدہ سانچہ", placeholder: "ترقیاتی نمونہ — قانونی جائزہ شدہ نہیں",
    labels: "فارم کی زبان", userLawyer: "ڈرافٹنگ سانچہ — دستخط سے پہلے نتیجہ اپنے وکیل سے چیک کروائیں", notEntitled: "آپ کی رکنیت فعال نہیں۔ دستاویز تیار کرنے کے لیے تجدید کریں۔", generating: "تیار ہو رہی ہے…" },
};

const JURISDICTION: Record<TemplateDefinition["jurisdiction"], Bilingual> = {
  federal: { en: "All Pakistan", ur: "پورا پاکستان" }, punjab: { en: "Punjab", ur: "پنجاب" }, sindh: { en: "Sindh", ur: "سندھ" },
  kpk: { en: "Khyber Pakhtunkhwa", ur: "خیبر پختونخوا" }, balochistan: { en: "Balochistan", ur: "بلوچستان" },
  ict: { en: "Islamabad", ur: "اسلام آباد" }, ajk: { en: "Azad Jammu & Kashmir", ur: "آزاد جموں و کشمیر" }, gb: { en: "Gilgit-Baltistan", ur: "گلگت بلتستان" },
};

const errMap = (errors: ValidationError[]) => Object.fromEntries(errors.map((e) => [e.path, e.message])) as Record<string, Bilingual>;

export function FormWizard(props: FormWizardProps) {
  const { definition: def } = props;
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(props.uiLang);
  const t = T[lang];
  const [data, setData] = useState<FormData>(props.initialData);
  const sections = useMemo(() => visibleSections(def, data), [def, data]);
  const [step, setStep] = useState(Math.min(props.initialStep, sections.length));
  const [maxVisited, setMaxVisited] = useState(step);
  const [errors, setErrors] = useState<Record<string, Bilingual>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [draftId, setDraftId] = useState(props.draftId);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(props.draftId ? "saved" : "idle");
  const [outLangs, setOutLangs] = useState<Lang[]>(def.languages.includes(props.uiLang) ? [props.uiLang] : [def.languages[0]]);
  const [ack, setAck] = useState(false);
  const [preview, setPreview] = useState<Lang | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const isReview = step >= sections.length;
  const current = sections[Math.min(step, sections.length - 1)];

  /* ---------------- autosave ---------------- */
  const title = useMemo(() => {
    const who = Object.entries(data).find(([k, v]) => /(_|^)name$/.test(k) && typeof v === "string" && v)?.[1];
    return `${def.documentName.en}${who ? ` — ${who}` : ""}`;
  }, [data, def.documentName.en]);

  const save = useCallback(async () => {
    if (!dirty.current) return true;
    dirty.current = false;
    setSaveState("saving");
    const r = await props.saveDraft({ draftId, versionId: def.versionId, documentId: def.documentId, title, data, step });
    if (r.draftId) { setDraftId(r.draftId); setSaveState("saved"); return true; }
    dirty.current = true;
    setSaveState("error");
    return false;
  }, [props, draftId, def.versionId, def.documentId, title, data, step]);

  useEffect(() => {
    if (!dirty.current) return;
    const h = setTimeout(save, 1500);
    return () => clearTimeout(h);
  }, [data, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /* ---------------- data updates ---------------- */
  const set = (key: string, v: FieldValue) => {
    dirty.current = true;
    setData((d) => ({ ...d, [key]: v }));
    setErrors((e) => { const n = { ...e }; delete n[key]; return n; });
  };
  const setItem = (section: string, i: number, key: string, v: FieldValue) => {
    dirty.current = true;
    setData((d) => {
      const items = [...((d[section] as RepeatItem[]) ?? [])];
      items[i] = { ...items[i], [key]: v };
      return { ...d, [section]: items };
    });
    setErrors((e) => { const n = { ...e }; delete n[`${section}.${i}.${key}`]; delete n[section]; return n; });
  };
  const addItem = (section: string) => { dirty.current = true; setData((d) => ({ ...d, [section]: [...((d[section] as RepeatItem[]) ?? []), {}] })); };
  const setUrdu = (path: string, urdu: string | null, english: string) => {
    dirty.current = true;
    setData((d) => withUrdu(d, path, urdu, english));
  };
  const removeItem = (section: string, i: number) => {
    dirty.current = true;
    setData((d) => ({ ...d, [section]: ((d[section] as RepeatItem[]) ?? []).filter((_, j) => j !== i) }));
  };

  // Repeating sections start with their minimum number of empty items.
  useEffect(() => {
    sections.forEach((s) => {
      if (s.repeat && !Array.isArray(data[s.key])) {
        setData((d) => ({ ...d, [s.key]: Array.from({ length: s.repeat!.min }, () => ({})) }));
      }
    });
  }, [sections, data]);

  /* ---------------- navigation ---------------- */
  const goTo = (i: number) => {
    setStep(i); setMaxVisited((m) => Math.max(m, i)); setBanner(null); setPreview(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void save();
  };
  const next = () => {
    const r = validateForm(def, data, { sections: [current.key] });
    if (!r.ok) { setErrors(errMap(r.errors)); setBanner(t.fixErrors); focusFirstError(r.errors); return; }
    setErrors({});
    goTo(step + 1);
  };

  /* ---------------- review & generate ---------------- */
  const full = useMemo(() => (isReview ? validateForm(def, data) : null), [isReview, def, data]);

  const previewHtml = useMemo(() => {
    if (!preview || !full?.ok) return null;
    try {
      return renderHtml(assemble(def, full.clean, preview), {
        forScreen: true,
        urduFont: { family: "Noto Nastaliq Urdu", url: `${window.location.origin}/fonts/NotoNastaliqUrdu-Regular.ttf` },
      });
    }
    catch { return null; }
  }, [preview, full, def]);

  const doGenerate = async () => {
    if (!full?.ok) {
      setErrors(errMap(full?.errors ?? []));
      const first = full?.errors[0];
      const s = sections.findIndex((sec) => first && (first.path === sec.key || first.path.startsWith(`${sec.key}.`) ||
        def.fields.some((f) => f.key === first.path && f.section === sec.key)));
      if (s >= 0) goTo(s);
      setBanner(t.fixErrors);
      return;
    }
    setBusy(true); setBanner(null);
    await save();
    const r = await props.generate({ versionId: def.versionId, data, languages: outLangs, draftId, acceptDisclaimer: ack });
    if (r.ok) { dirty.current = false; router.push(`/my-documents/${r.documentIds[0]}?created=${r.documentIds.length}`); return; }
    setBusy(false);
    if (r.reason === "not_entitled") setBanner(r.message ?? t.notEntitled);
    else if (r.errors?.length) { setErrors(errMap(r.errors)); setBanner(t.fixErrors); }
    else setBanner(r.message ?? "Something went wrong.");
  };

  const warnings = formalityWarnings(def, lang);
  const urduItems = useMemo(() => (isReview && outLangs.includes("ur") ? urduCandidates(def, data) : []), [isReview, outLangs, def, data]);
  const canGenerate = full?.ok && outLangs.length > 0 && (!props.needsDisclaimer || ack) && !busy;

  /* ---------------- render ---------------- */
  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} lang={lang} className={cn("mx-auto max-w-4xl", lang === "ur" && "font-urdu")}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-navy-900">{def.documentName[lang]}</h1>
          <p className="mt-1 text-sm text-muted">{def.variantName[lang]} · {JURISDICTION[def.jurisdiction][lang]} · v{def.versionNumber}</p>
          {def.isPlaceholder ? (
            <p className="mt-2 inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700"><AlertTriangle className="size-3" />{t.placeholder}</p>
          ) : def.reviewBasis === "user_lawyer" ? (
            <p className="mt-2 inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800"><AlertTriangle className="size-3" />{t.userLawyer}</p>
          ) : def.legalReview ? (
            <p className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-700"><ShieldCheck className="size-3.5" />{t.reviewed}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <div role="group" aria-label={t.labels} className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
            {(["en", "ur"] as Lang[]).map((l) => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
                className={cn("rounded-md px-2.5 py-1", lang === l ? "bg-navy-900 text-white" : "text-muted")}>{l === "en" ? "English" : "اردو"}</button>
            ))}
          </div>
          <SaveIndicator state={saveState} t={t} />
        </div>
      </header>

      {/* Progress */}
      <nav aria-label="Progress" className="mb-8">
        <div className="mb-2 flex justify-between text-xs text-muted">
          <span>{isReview ? t.review : `${t.step} ${step + 1} ${t.of} ${sections.length}`}</span>
          <span>{Math.round((Math.min(step, sections.length) / sections.length) * 100)}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-navy-100">
          <div className="h-full rounded-full bg-gold-500 transition-all" style={{ width: `${(Math.min(step, sections.length) / sections.length) * 100}%` }} />
        </div>
        <ol className="mt-4 hidden flex-wrap gap-2 md:flex">
          {[...sections.map((s) => s.title[lang]), t.review].map((label, i) => (
            <li key={label + i}>
              <button type="button" disabled={i > maxVisited} onClick={() => goTo(i)} aria-current={i === step ? "step" : undefined}
                className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                  i === step ? "border-navy-900 bg-navy-900 text-white" : i < step ? "border-navy-100 bg-navy-50 text-navy-800" : "border-line text-muted",
                  "disabled:cursor-not-allowed disabled:opacity-50")}>
                {i < step && <Check className="size-3" />}{label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {banner && <Alert tone="error" className="mb-6">{banner}</Alert>}

      {!isReview && current && (
        <Card><CardBody className="p-6 sm:p-8">
          <h2 className="font-semibold text-navy-900">{current.title[lang]}</h2>
          {current.description && <p className="mt-1 text-sm text-muted">{current.description[lang]}</p>}

          {current.repeat ? (
            <div className="mt-6 space-y-5">
              {((data[current.key] as RepeatItem[]) ?? []).map((item, i, arr) => (
                <div key={i} className="rounded-lg border border-line p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{current.repeat!.itemLabel[lang]} {i + 1}</h3>
                    {arr.length > current.repeat!.min && (
                      <button type="button" onClick={() => removeItem(current.key, i)} className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline">
                        <Trash2 className="size-3.5" />{t.remove}
                      </button>
                    )}
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    {visibleFields(def, current.key, data, item).map((f) => (
                      <FieldInput key={f.key} field={f} lang={lang} idPrefix={`${current.key}-${i}-`} value={item[f.key]}
                        error={errors[`${current.key}.${i}.${f.key}`]} onChange={(v) => setItem(current.key, i, f.key, v)} />
                    ))}
                  </div>
                </div>
              ))}
              {errors[current.key] && <p className="text-sm text-red-600">{errors[current.key][lang]}</p>}
              {((data[current.key] as RepeatItem[]) ?? []).length < current.repeat.max && (
                <Button type="button" variant="outline" onClick={() => addItem(current.key)}><Plus />{t.add} {current.repeat.itemLabel[lang]}</Button>
              )}
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {visibleFields(def, current.key, data).map((f) => (
                <FieldInput key={f.key} field={f} lang={lang} value={data[f.key] as FieldValue} error={errors[f.key]} onChange={(v) => set(f.key, v)} />
              ))}
            </div>
          )}
        </CardBody></Card>
      )}

      {isReview && (
        <div className="space-y-6">
          <div>
            <h2 className="font-serif text-2xl text-navy-900">{t.reviewTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.reviewIntro}</p>
          </div>

          {sections.map((s, i) => (
            <Card key={s.key}><CardBody>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold text-navy-900">{s.title[lang]}</h3>
                <button type="button" onClick={() => goTo(i)} className="inline-flex items-center gap-1 text-sm text-navy-800 hover:underline"><Pencil className="size-3.5" />{t.edit}</button>
              </div>
              {s.repeat ? (
                ((data[s.key] as RepeatItem[]) ?? []).map((item, j) => (
                  <dl key={j} className="mb-3 grid gap-x-6 gap-y-1 border-t border-line pt-3 text-sm sm:grid-cols-[200px_1fr]">
                    <dt className="col-span-full text-xs font-semibold uppercase text-muted">{s.repeat!.itemLabel[lang]} {j + 1}</dt>
                    {visibleFields(def, s.key, data, item).map((f) => <ReviewRow key={f.key} f={f} v={item[f.key]} lang={lang} err={errors[`${s.key}.${j}.${f.key}`]} />)}
                  </dl>
                ))
              ) : (
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[200px_1fr]">
                  {visibleFields(def, s.key, data).map((f) => <ReviewRow key={f.key} f={f} v={data[f.key] as FieldValue} lang={lang} err={errors[f.key]} />)}
                </dl>
              )}
            </CardBody></Card>
          ))}

          {warnings.length > 0 && (
            <Alert tone="warning">
              <p className="mb-2 flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" />{t.needs}</p>
              <ul className="list-disc space-y-1 ps-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </Alert>
          )}

          <Card><CardBody className="space-y-4">
            <fieldset>
              <legend className="mb-2 font-semibold text-navy-900">{t.language}</legend>
              <div className="flex gap-3">
                {def.languages.map((l) => {
                  const on = outLangs.includes(l);
                  return (
                    <label key={l} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2.5 text-sm", on ? "border-navy-900 bg-navy-50" : "border-line")}>
                      <input type="checkbox" checked={on} className="size-4 accent-navy-900"
                        onChange={() => setOutLangs((o) => (on ? o.filter((x) => x !== l) : [...o, l]))} />
                      {l === "en" ? t.english : t.urdu}
                    </label>
                  );
                })}
              </div>
              {outLangs.length > 1 && <p className="mt-2 text-xs text-muted">{t.both}</p>}
            </fieldset>

            <UrduSpellings items={urduItems} lang={lang} onChange={setUrdu} />

            <div className="flex flex-wrap gap-2">
              {def.languages.map((l) => (
                <Button key={l} type="button" variant="outline" size="sm" disabled={!full?.ok} onClick={() => setPreview(preview === l ? null : l)}>
                  {preview === l ? <X /> : <Eye />}{preview === l ? t.hidePreview : `${t.preview} (${l === "en" ? "EN" : "اردو"})`}
                </Button>
              ))}
            </div>
            {previewHtml && (
              <iframe title="Document preview" sandbox="" srcDoc={previewHtml}
                className="h-[70vh] w-full rounded-lg border border-line bg-white shadow-inner" />
            )}

            {props.needsDisclaimer && (
              <div className="rounded-lg border border-line bg-navy-50/60 p-4 text-sm">
                <p className="text-muted" dir="ltr" lang="en">{props.disclaimer}</p>
                <label className="mt-3 flex items-start gap-3 font-medium">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 size-4 accent-navy-900" />{t.ack}
                </label>
              </div>
            )}
          </CardBody></Card>
        </div>
      )}

      {/* Footer navigation */}
      <div className="sticky bottom-0 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-line bg-paper/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-6">
        <div className="flex gap-2">
          {step > 0 && <Button type="button" variant="outline" onClick={() => goTo(step - 1)}><ChevronLeft className="rtl:rotate-180" />{t.back}</Button>}
          <Button type="button" variant="ghost" onClick={async () => { dirty.current = true; if (await save()) router.push("/drafts"); }}><Save />{t.saveExit}</Button>
        </div>
        {isReview ? (
          <Button type="button" size="lg" variant="gold" disabled={!canGenerate} onClick={doGenerate}>
            {busy ? <Loader2 className="animate-spin" /> : <FileDown />}{busy ? t.generating : t.generate}
          </Button>
        ) : (
          <Button type="button" size="lg" onClick={next}>{step === sections.length - 1 ? t.review : t.next}<ChevronRight className="rtl:rotate-180" /></Button>
        )}
      </div>
    </div>
  );
}

function ReviewRow({ f, v, lang, err }: { f: TemplateDefinition["fields"][number]; v: FieldValue; lang: Lang; err?: Bilingual }) {
  const shown = v === undefined || v === null || v === "" ? "—"
    : f.options ? (f.options.find((o) => o.value === String(v))?.label[lang] ?? String(v))
    : typeof v === "boolean" ? (v ? (lang === "ur" ? "ہاں" : "Yes") : (lang === "ur" ? "نہیں" : "No"))
    : f.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? formatDate(String(v), lang)
    : String(v);
  return (
    <>
      <dt className="text-muted">{f.label[lang]}</dt>
      <dd className={cn("whitespace-pre-wrap break-words", err && "text-red-700")}>{shown}{err && <span className="block text-xs">{err[lang]}</span>}</dd>
    </>
  );
}

function SaveIndicator({ state, t }: { state: "idle" | "saving" | "saved" | "error"; t: (typeof T)["en"] }) {
  const map = {
    idle: [t.unsaved, "text-muted"], saving: [t.saving, "text-muted"], saved: [t.saved, "text-emerald-700"], error: ["⚠ " + t.unsaved, "text-red-700"],
  } as const;
  const [label, cls] = map[state];
  return <span role="status" className={cn("flex items-center gap-1 text-xs", cls)}>{state === "saving" && <Loader2 className="size-3 animate-spin" />}{state === "saved" && <Check className="size-3" />}{label}</span>;
}

function focusFirstError(errors: ValidationError[]) {
  const first = errors[0];
  if (!first) return;
  const parts = first.path.split(".");
  const id = parts.length === 3 ? `${parts[0]}-${parts[1]}-${parts[2]}` : first.path;
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}
