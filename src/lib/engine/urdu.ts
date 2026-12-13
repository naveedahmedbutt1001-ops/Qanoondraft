import type { FieldDef, FormData, RepeatItem, TemplateDefinition } from "./types";
import { visibleFields, visibleSections } from "./validators";
import { looksLikeSentence, needsUrdu, toUrdu } from "../urdu/transliterate";

/**
 * Urdu spellings of answers typed in English letters.
 * Stored inside the form data under a reserved key, as a one-item list so it
 * fits the FormData type: { "__ur": [{ "principal_name": "عمر بیگ", "witnesses.0.witness_name": "…" }] }.
 * The English document always uses what the user typed.
 */
export const URDU_KEY = "__ur";

/** Field types whose free text is converted; numbers, CNICs, phones, emails, dates and choices never are. */
const CONVERTIBLE = new Set<FieldDef["type"]>(["text", "textarea"]);
export const isConvertible = (f: FieldDef | undefined) => !!f && CONVERTIBLE.has(f.type);

export function getUrduMap(data: FormData): Record<string, string> {
  const v = data[URDU_KEY];
  const first = Array.isArray(v) ? v[0] : undefined;
  if (!first || typeof first !== "object") return {};
  return Object.fromEntries(Object.entries(first).filter(([, x]) => typeof x === "string" && x.trim())) as Record<string, string>;
}

/** The English text a saved spelling was made for is kept beside it ("path#src"),
 *  so a spelling stops applying as soon as the English answer changes. */
const SRC = "#src";

export function withUrdu(data: FormData, path: string, urdu: string | null, english: string): FormData {
  const map: RepeatItem = { ...getUrduMap(data) };
  if (urdu === null || !urdu.trim()) { delete map[path]; delete map[path + SRC]; }
  else { map[path] = urdu.trim(); map[path + SRC] = english; }
  return { ...data, [URDU_KEY]: [map] };
}

function savedFor(map: Record<string, string>, path: string, english: string): string | undefined {
  return map[path] && map[path + SRC] === english ? map[path] : undefined;
}

/** Urdu text for one answer: the user's saved spelling, else an automatic conversion (short text only). */
export function urduFor(data: FormData, path: string, field: FieldDef | undefined, value: string): string {
  if (!isConvertible(field) || !needsUrdu(value)) return value;
  const saved = savedFor(getUrduMap(data), path, value);
  if (saved) return saved;
  return looksLikeSentence(value) ? value : toUrdu(value);
}

export interface UrduCandidate {
  path: string;
  field: FieldDef;
  /** e.g. "Witness 2" for repeating sections */
  itemLabel?: { en: string; ur: string };
  english: string;
  urdu: string;
  /** true when the user changed the automatic spelling */
  edited: boolean;
  /** long sentences are not converted automatically: the user should write them in Urdu */
  sentence: boolean;
}

/** Every visible answer that will be shown in Urdu script in an Urdu document. */
export function urduCandidates(tpl: TemplateDefinition, data: FormData): UrduCandidate[] {
  const map = getUrduMap(data);
  const out: UrduCandidate[] = [];
  const add = (f: FieldDef, path: string, raw: unknown, itemLabel?: { en: string; ur: string }) => {
    if (!isConvertible(f) || typeof raw !== "string" || !needsUrdu(raw)) return;
    const sentence = looksLikeSentence(raw);
    const auto = sentence ? "" : toUrdu(raw);
    const saved = savedFor(map, path, raw);
    out.push({ path, field: f, itemLabel, english: raw, urdu: saved ?? auto, edited: !!saved && saved !== auto, sentence });
  };
  for (const section of visibleSections(tpl, data)) {
    if (section.repeat) {
      const items = Array.isArray(data[section.key]) ? (data[section.key] as RepeatItem[]) : [];
      items.forEach((item, i) => {
        for (const f of visibleFields(tpl, section.key, data, item)) {
          add(f, `${section.key}.${i}.${f.key}`, item[f.key], {
            en: `${section.repeat!.itemLabel.en} ${i + 1}`, ur: `${section.repeat!.itemLabel.ur} ${i + 1}`,
          });
        }
      });
    } else {
      for (const f of visibleFields(tpl, section.key, data)) add(f, f.key, data[f.key]);
    }
  }
  return out;
}
