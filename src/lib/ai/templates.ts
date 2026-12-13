/**
 * AI → template draft (admins) and AI → finished document (subscribers).
 * The AI's answer is never trusted as-is: it is parsed, reduced to the engine's
 * known shapes, linted, and (for templates) sent back once for repair.
 */
import type {
  Bilingual, ClauseDef, ClauseKind, Condition, DocumentBlock, FieldDef, FieldType, Formalities, Jurisdiction, SectionDef, TemplateDefinition,
} from "@/lib/engine";
import { lintTemplate } from "@/lib/engine";
import { complete, extractJson, AiError, type AiConnection } from "./client";

const FIELD_TYPES: FieldType[] = ["text", "textarea", "select", "radio", "checkbox", "date", "cnic", "phone", "email", "number", "currency"];
const CLAUSE_KINDS: ClauseKind[] = ["title", "heading", "preamble", "recital", "clause", "signature_block", "witness_block", "note"];
const JURIS: Record<Jurisdiction, string> = {
  federal: "all of Pakistan (federal law)", punjab: "Punjab", sindh: "Sindh", kpk: "Khyber Pakhtunkhwa", balochistan: "Balochistan",
  ict: "Islamabad Capital Territory", ajk: "Azad Jammu & Kashmir", gb: "Gilgit-Baltistan",
};

const str = (v: unknown, max = 4000) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : "");
const keyOf = (v: unknown) => str(v, 60).toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1");
const bi = (v: unknown, fallback = ""): Bilingual => {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const en = str(o.en, 500) || (typeof v === "string" ? v : fallback);
  return { en, ur: str(o.ur, 500) || en };
};

// ------------------------------------------------------------------ admin: template drafts
export interface TemplateRequest {
  documentName: string;
  categoryName?: string;
  jurisdiction: Jurisdiction;
  instructions: string;
}
export interface TemplateDraft {
  sections: SectionDef[]; fields: FieldDef[]; clauses: ClauseDef[]; formalities: Formalities; legalBasis: string | null; languages: ("en" | "ur")[];
}

export const TEMPLATE_SYSTEM = `You are a senior Pakistani legal drafter building a reusable, bilingual (English + Urdu) document TEMPLATE for a document-automation website.
Users answer a short form; the answers fill {{placeholders}} in the clauses. Reply with ONE JSON object only, no prose, in exactly this shape:

{
  "sections": [ { "key": "snake_case", "title": {"en": "...", "ur": "..."},
                  "repeat": {"min": 2, "max": 4, "itemLabel": {"en": "Witness", "ur": "گواہ"}} /* only for repeating groups */ } ],
  "fields": [ { "key": "snake_case", "section": "<section key>", "type": "text|textarea|select|radio|checkbox|date|cnic|phone|email|number|currency",
                "label": {"en": "...", "ur": "..."}, "help": {"en": "...", "ur": "..."} /* optional */, "required": true,
                "options": [ {"value": "snake_case", "label": {"en": "...", "ur": "..."}} ] /* select/radio only */,
                "showWhen": <condition> /* optional */ } ],
  "clauses": [ { "key": "snake_case", "kind": "title|heading|preamble|recital|clause|signature_block|witness_block|note",
                 "numbered": true /* for operative clauses */, "includeWhen": <condition> /* optional */,
                 "repeatOver": "<repeating section key>" /* renders once per item, e.g. each witness */,
                 "body": {"en": "...", "ur": "..."} } ],
  "formalities": {"stampPaper": true, "notarization": false, "attestation": true, "registration": false, "witnesses": 2, "courtFiling": false, "lawyerReview": true},
  "legalBasis": "Short notes on the statutes/rules a lawyer should verify (e.g. Contract Act 1872 s.10). Mark anything uncertain 'VERIFY'."
}

Rules:
- Placeholders: {{field_key}}. Formatters: {{key|date}} (dates), {{key|amount}} (rupee amounts with commas), {{key|words}} (amount in words), {{key?}} for optional values. Inside a repeatOver clause, use the repeating section's field keys directly and {{$index}} for the item number.
- Every placeholder must be a field key; every field must be used in at least one clause.
- Conditions: {"field":"key","op":"eq","value":"x"} | {"field":"key","op":"truthy"} | {"all":[...]} | {"any":[...]} | {"not":{...}}. Use them for optional clauses chosen by checkboxes/selects.
- Use "cnic" for CNIC numbers, "date" for dates, "currency" for money (PKR), "phone" for mobiles. Parties: name, relation (select: son of / daughter of / wife of), father's/husband's name, CNIC, address.
- Include a title clause, a preamble identifying the parties, numbered operative clauses, signature blocks and (where customary) a witnesses section with min 2.
- Urdu must be formal legal Urdu as used in Pakistani documents (e.g. مختار نامہ, اقرار نامہ, حلف نامہ). Keep placeholders identical in both languages.
- Do not invent case citations. Do not include fees or stamp-duty amounts as facts; put such items in legalBasis to verify.`;

export function templatePrompt(r: TemplateRequest): { system: string; user: string } {
  return {
    system: TEMPLATE_SYSTEM,
    user: `Document: ${r.documentName}\nCategory: ${r.categoryName ?? "—"}\nApplies in: ${JURIS[r.jurisdiction]}\n\nWhat the template must cover (from the site admin):\n${r.instructions.slice(0, 6000)}`,
  };
}

function cond(v: unknown): Condition | undefined {
  return v && typeof v === "object" ? (v as Condition) : undefined;   // shape checked by lintTemplate
}

/** Reduce the AI's JSON to the engine's types; unknown things are dropped. */
export function normalizeTemplate(raw: unknown): TemplateDraft {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sections: SectionDef[] = (Array.isArray(o.sections) ? o.sections : []).slice(0, 20).map((s: Record<string, unknown>) => {
    const rep = s.repeat as Record<string, unknown> | undefined;
    return {
      key: keyOf(s.key) || "details", title: bi(s.title, "Details"),
      ...(s.description ? { description: bi(s.description) } : {}),
      ...(rep && typeof rep === "object" ? { repeat: {
        min: Math.max(0, Math.min(10, Number(rep.min) || 0)), max: Math.max(1, Math.min(20, Number(rep.max) || 4)), itemLabel: bi(rep.itemLabel, "Item"),
      } } : {}),
      ...(cond(s.showWhen) ? { showWhen: cond(s.showWhen) } : {}),
    };
  });
  const seenS = new Set<string>();
  const uniqSections = sections.filter((s) => !seenS.has(s.key) && seenS.add(s.key));
  if (!uniqSections.length) uniqSections.push({ key: "details", title: { en: "Details", ur: "تفصیلات" } });

  const fields: FieldDef[] = [];
  const seenF = new Set<string>();
  for (const f of (Array.isArray(o.fields) ? o.fields : []).slice(0, 120) as Record<string, unknown>[]) {
    const key = keyOf(f.key);
    if (!key || seenF.has(key)) continue;
    seenF.add(key);
    const type = FIELD_TYPES.includes(f.type as FieldType) ? (f.type as FieldType) : "text";
    const section = seenS.has(keyOf(f.section)) ? keyOf(f.section) : uniqSections[0].key;
    const options = Array.isArray(f.options)
      ? (f.options as Record<string, unknown>[]).slice(0, 30).map((x) => ({ value: keyOf(x.value) || keyOf(str(x.label as string)) || "option", label: bi(x.label, str(x.value)) }))
      : undefined;
    fields.push({
      key, section, type: (type === "select" || type === "radio") && !options?.length ? "text" : type,
      label: bi(f.label, key), required: f.required !== false,
      ...(f.help ? { help: bi(f.help) } : {}),
      ...(options?.length && (type === "select" || type === "radio") ? { options } : {}),
      ...(cond(f.showWhen) ? { showWhen: cond(f.showWhen) } : {}),
      ...(type === "cnic" ? { sensitive: true } : {}),
      ...(type === "text" ? { validation: { maxLength: 200 } } : type === "textarea" ? { validation: { maxLength: 3000 } } : {}),
    });
  }

  const clauses: ClauseDef[] = [];
  const seenC = new Set<string>();
  (Array.isArray(o.clauses) ? o.clauses : []).slice(0, 150).forEach((c: Record<string, unknown>, i: number) => {
    let key = keyOf(c.key) || `c${i + 1}`;
    while (seenC.has(key)) key = `${key}_${i}`;
    seenC.add(key);
    const body = (c.body && typeof c.body === "object" ? c.body : {}) as Record<string, unknown>;
    const en = str(body.en), ur = str(body.ur);
    if (!en && !ur) return;
    const kind = CLAUSE_KINDS.includes(c.kind as ClauseKind) ? (c.kind as ClauseKind) : "clause";
    const rep = keyOf(c.repeatOver);
    clauses.push({
      key, kind, ...(typeof c.numbered === "boolean" ? { numbered: c.numbered } : {}),
      ...(cond(c.includeWhen) ? { includeWhen: cond(c.includeWhen) } : {}),
      ...(rep && uniqSections.some((s) => s.key === rep && s.repeat) ? { repeatOver: rep } : {}),
      body: { ...(en ? { en } : {}), ...(ur ? { ur } : {}) },
    });
  });

  const fm = (o.formalities && typeof o.formalities === "object" ? o.formalities : {}) as Record<string, unknown>;
  const formalities: Formalities = {};
  for (const k of ["stampPaper", "notarization", "attestation", "registration", "courtFiling", "lawyerReview"] as const) if (typeof fm[k] === "boolean") formalities[k] = fm[k] as boolean;
  if (Number.isInteger(fm.witnesses) && (fm.witnesses as number) >= 0 && (fm.witnesses as number) <= 10) formalities.witnesses = fm.witnesses as number;

  const languages: ("en" | "ur")[] = clauses.every((c) => c.body.ur) ? ["en", "ur"] : ["en"];
  return { sections: uniqSections, fields, clauses, formalities, legalBasis: str(o.legalBasis, 3000) || null, languages };
}

export function draftProblems(d: TemplateDraft, name: string, jurisdiction: Jurisdiction): string[] {
  const def: TemplateDefinition = {
    versionId: "ai", versionNumber: 0, documentName: { en: name, ur: name }, variantName: { en: "Standard", ur: "معیاری" },
    jurisdiction, languages: d.languages, isPlaceholder: false, formalities: d.formalities, sections: d.sections, fields: d.fields, clauses: d.clauses,
  };
  const p = lintTemplate(def);
  if (!d.clauses.length) p.unshift("No clauses were produced.");
  if (!d.fields.length) p.unshift("No form questions were produced.");
  if (!d.languages.includes("ur")) p.push("Some clauses have no Urdu text.");
  return p;
}

/** Ask the AI for a template, then once more to fix any problems the checks find. */
export async function generateTemplateDraft(c: AiConnection, r: TemplateRequest, fetchImpl?: typeof fetch): Promise<{ draft: TemplateDraft; problems: string[]; chars: { in: number; out: number } }> {
  const p = templatePrompt(r);
  let out = await complete(c, { ...p, json: true, maxTokens: 16000 }, fetchImpl);
  let chars = { in: p.system.length + p.user.length, out: out.length };
  let draft = normalizeTemplate(extractJson(out));
  let problems = draftProblems(draft, r.documentName, r.jurisdiction);
  if (problems.length) {
    const fix = `${p.user}\n\nYour previous answer:\n${JSON.stringify({ ...draft, legalBasis: draft.legalBasis })}\n\nIt has these problems — return the corrected FULL JSON object:\n- ${problems.slice(0, 30).join("\n- ")}`;
    try {
      out = await complete(c, { system: p.system, user: fix, json: true, maxTokens: 16000 }, fetchImpl);
      chars = { in: chars.in + fix.length, out: chars.out + out.length };
      const second = normalizeTemplate(extractJson(out));
      const secondProblems = draftProblems(second, r.documentName, r.jurisdiction);
      if (secondProblems.length <= problems.length) { draft = second; problems = secondProblems; }
    } catch { /* keep the first draft and show its problems */ }
  }
  return { draft, problems, chars };
}

// ------------------------------------------------------------------ subscribers: finished documents
export interface DocumentRequest {
  categoryName: string;
  language: "en" | "ur";
  jurisdiction: Jurisdiction;
  title: string;
  description: string;
}

export const DOCUMENT_SYSTEM = `You are a careful Pakistani legal drafter. Draft ONE complete legal document from the user's description.
Reply with ONE JSON object only:
{"title": "...", "blocks": [ {"kind": "title|heading|preamble|recital|clause|signature_block|witness_block|note", "text": "..."} ]}
or, if the request is not for a legal document, or asks for something unlawful, deceptive or a forgery:
{"refuse": "one sentence explaining why"}

Rules:
- Write in the requested language. Urdu must be formal legal Urdu as used in Pakistani documents.
- Use only facts the user gave. Where a detail is missing write a clear blank such as "[_____ CNIC number]" — never invent names, CNIC numbers, dates or amounts.
- Structure: title, preamble identifying the parties, numbered operative clauses ("clause"), then signature blocks and, where customary, witness blocks.
- Write numbers, CNICs and dates exactly as given. Do not cite case law. Keep it practical and enforceable in Pakistan.
- Plain text only inside "text" (no markdown). Use \\n for line breaks inside signature/witness blocks.`;

export function documentPrompt(r: DocumentRequest): { system: string; user: string } {
  return {
    system: DOCUMENT_SYSTEM,
    user: `Language: ${r.language === "ur" ? "Urdu" : "English"}\nApplies in: ${JURIS[r.jurisdiction]}\nCategory: ${r.categoryName}\nDocument wanted: ${r.title.slice(0, 200)}\n\nDetails from the user:\n${r.description.slice(0, 6000)}`,
  };
}

/** Keep only well-formed blocks, number the clauses, cap sizes. */
export function normalizeDocument(raw: unknown): { title: string; blocks: DocumentBlock[] } {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof o.refuse === "string" && o.refuse.trim()) throw new AiError(`The AI declined: ${o.refuse.slice(0, 300)}`);
  let n = 0;
  const blocks: DocumentBlock[] = (Array.isArray(o.blocks) ? o.blocks : []).slice(0, 200).flatMap((b: Record<string, unknown>) => {
    const text = str(b.text, 6000).replace(/\*\*|__|^#+\s*/gm, "").trim();
    if (!text) return [];
    const kind = CLAUSE_KINDS.includes(b.kind as ClauseKind) ? (b.kind as ClauseKind) : "clause";
    return [{ kind, text, ...(kind === "clause" ? { number: ++n } : {}) }];
  });
  if (blocks.length < 3) throw new AiError("The AI did not produce a usable document. Please add more detail and try again.");
  const title = str(o.title, 200).trim() || blocks.find((b) => b.kind === "title")?.text || "Draft";
  if (!blocks.some((b) => b.kind === "title")) blocks.unshift({ kind: "title", text: title });
  return { title, blocks };
}

export async function generateDocumentDraft(c: AiConnection, r: DocumentRequest, fetchImpl?: typeof fetch) {
  const p = documentPrompt(r);
  const out = await complete(c, { ...p, json: true, maxTokens: 12000 }, fetchImpl);
  return { ...normalizeDocument(extractJson(out)), chars: { in: p.system.length + p.user.length, out: out.length } };
}
