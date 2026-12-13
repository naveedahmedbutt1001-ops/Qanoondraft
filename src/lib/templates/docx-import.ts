import { inflateRawSync } from "node:zlib";
import type { ClauseDef, ClauseKind, FieldDef, FieldType, SectionDef } from "@/lib/engine/types";

/**
 * Turn an uploaded Word (.docx) or plain-text file into a draft template:
 *   - every paragraph becomes a clause (Title style -> title, Heading styles or
 *     short ALL-CAPS lines -> heading, Word numbered lists -> numbered clauses);
 *   - every {{placeholder}} (or Word mail-merge «Field») becomes a form question,
 *     with its type guessed from the name (cnic, date, amount, phone, email…).
 * No dependencies: a .docx is a ZIP, read here with node:zlib.
 */

export interface ImportedParagraph { text: string; style?: string; numbered?: boolean }

// ------------------------------------------------------------------ ZIP / DOCX
function readZipEntry(buf: Buffer, wanted: string): Buffer | null {
  // End of central directory: last 22..65557 bytes.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    if (name === wanted) {
      if (buf.readUInt32LE(local) !== 0x04034b50) return null;
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + compSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data, { maxOutputLength: 50 * 1024 * 1024 });
      return null;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const decodeXml = (s: string) => s
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&amp;/g, "&");

export function parseDocx(buf: Buffer): ImportedParagraph[] {
  const xml = readZipEntry(buf, "word/document.xml");
  if (!xml) throw new Error("This doesn't look like a Word .docx file. In Word, use File → Save As → Word Document (.docx).");
  const body = xml.toString("utf8");
  const out: ImportedParagraph[] = [];
  for (const m of body.matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    const p = m[0];
    const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1];
    const numbered = /<w:numPr>/.test(p);
    let text = "";
    for (const r of p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g)) {
      if (r[0].startsWith("<w:tab")) text += " ";
      else if (r[0].startsWith("<w:br") || r[0].startsWith("<w:cr")) text += "\n";
      else text += decodeXml(r[1]);
    }
    text = text.replace(/[ \t]+/g, " ").trim();
    if (text) out.push({ text, style, numbered });
  }
  return out;
}

/** Plain text: one paragraph per line; "# " = heading; "1." / "1)" = numbered. */
export function parseText(txt: string): ImportedParagraph[] {
  return txt.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    if (/^#{1,3}\s+/.test(line)) return { text: line.replace(/^#{1,3}\s+/, ""), style: "Heading1" };
    const num = /^(\d{1,3})[.)]\s+(.*)$/.exec(line);
    if (num) return { text: num[2], numbered: true };
    return { text: line };
  });
}

// ------------------------------------------------------------------ placeholders
const PLACEHOLDER = /\{\{\s*([^{}|?]+?)\s*(\?)?\s*((?:\|\s*[a-z]+\s*)*)\}\}|«([^»]{1,60})»/g;

export function toKey(label: string): string {
  let k = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
  if (!k) k = "field";
  if (/^\d/.test(k)) k = `f_${k}`;
  return k;
}

/** Rewrite placeholders into the engine's canonical form and collect them. */
export function normalizePlaceholders(text: string, found: Map<string, { optional: boolean; filters: Set<string>; raw: string }>): string {
  return text.replace(PLACEHOLDER, (_m, name: string | undefined, q: string | undefined, filters: string | undefined, merge: string | undefined) => {
    const raw = (name ?? merge ?? "").trim();
    const key = toKey(raw);
    // The engine applies one formatter per placeholder: keep the first one it knows.
    const fl = (filters ?? "").split("|").map((f) => f.trim()).filter((f) => ["date", "amount", "words", "upper"].includes(f)).slice(0, 1);
    const entry = found.get(key) ?? { optional: true, filters: new Set<string>(), raw };
    entry.optional = entry.optional && !!q;
    fl.forEach((f) => entry.filters.add(f));
    found.set(key, entry);
    return `{{${key}${q ? "?" : ""}${fl.map((f) => `|${f}`).join("")}}}`;
  });
}

const ACRONYMS: Record<string, string> = { cnic: "CNIC", nic: "NIC", ntn: "NTN", id: "ID", pkr: "PKR", llc: "LLC", pvt: "Pvt", no: "No." };
export const humanize = (key: string) =>
  key.split("_").filter(Boolean).map((w, i) => ACRONYMS[w] ?? (i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

export function guessType(key: string, filters: Set<string>): FieldType {
  if (filters.has("date") || /(^|_)(date|dated|dob|day_of|on)$|date_|_date/.test(key)) return "date";
  if (filters.has("amount") || filters.has("words") || /amount|price|rent|salary|fee|sum|consideration|payment|deposit|advance|value|cost|loan|bayana/.test(key)) return "currency";
  if (/cnic|(^|_)nic($|_)|id_card|nicop/.test(key)) return "cnic";
  if (/phone|mobile|cell|whatsapp|contact_no|tel/.test(key)) return "phone";
  if (/email/.test(key)) return "email";
  if (/address|details|description|reason|purpose|statement|particulars|grounds|terms|conditions|remarks|facts/.test(key)) return "textarea";
  if (/(^|_)(age|count|quantity|percent|percentage|number_of|no_of|months|years|days)($|_)/.test(key)) return "number";
  return "text";
}

// ------------------------------------------------------------------ build
export interface ImportResult {
  sections: SectionDef[];
  fields: FieldDef[];
  clauses: ClauseDef[];
  languages: ("en" | "ur")[];
  warnings: string[];
}

function kindOf(p: ImportedParagraph, index: number, hasTitleStyle: boolean): { kind: ClauseKind; numbered: boolean } {
  const st = (p.style ?? "").toLowerCase();
  if (st === "title" || (!hasTitleStyle && index === 0)) return { kind: "title", numbered: false };
  if (/heading|subtitle/.test(st)) return { kind: "heading", numbered: false };
  const letters = p.text.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 3 && p.text.length <= 80 && letters === letters.toUpperCase() && !p.text.includes("{{")) return { kind: "heading", numbered: false };
  if (/^(_{3,}|signature|signed by|executant|دستخط)/i.test(p.text)) return { kind: "signature_block", numbered: false };
  if (p.numbered) return { kind: "clause", numbered: true };
  return { kind: "clause", numbered: false };
}

export function buildFromParagraphs(en: ImportedParagraph[], ur?: ImportedParagraph[]): ImportResult {
  const warnings: string[] = [];
  if (!en.length) throw new Error("The English file has no text.");
  if (en.length > 400) throw new Error("That file has more than 400 paragraphs. Split it into smaller documents.");
  if (ur && ur.length !== en.length) {
    throw new Error(`The English file has ${en.length} paragraphs but the Urdu file has ${ur.length}. Each English paragraph needs exactly one matching Urdu paragraph, in the same order.`);
  }

  const found = new Map<string, { optional: boolean; filters: Set<string>; raw: string }>();
  const enText = en.map((p) => normalizePlaceholders(p.text, found));
  const enKeys = new Set(found.keys());
  const urText = ur?.map((p) => normalizePlaceholders(p.text, found));
  const urOnly = [...found.keys()].filter((k) => !enKeys.has(k));
  if (urOnly.length) warnings.push(`The Urdu file uses ${urOnly.map((k) => `{{${k}}}`).join(", ")} which the English file doesn't. They were added as questions; check they're spelled the same in both files.`);
  if (!found.size) warnings.push("No {{placeholders}} were found, so the form has no questions. Type {{like_this}} wherever a detail should be filled in.");

  const hasTitleStyle = en.some((p) => (p.style ?? "").toLowerCase() === "title");
  const clauses: ClauseDef[] = en.map((p, i) => {
    const { kind, numbered } = kindOf(p, i, hasTitleStyle);
    return { key: `p${String(i + 1).padStart(3, "0")}`, kind, numbered, body: { en: enText[i], ...(urText ? { ur: urText[i] } : {}) } };
  });

  // Group questions by their first word when several share it ("tenant_name", "tenant_cnic" -> Tenant).
  const prefixes = new Map<string, number>();
  for (const k of found.keys()) { const pre = k.split("_")[0]; prefixes.set(pre, (prefixes.get(pre) ?? 0) + 1); }
  const sectionOf = (k: string) => { const pre = k.split("_")[0]; return k.includes("_") && (prefixes.get(pre) ?? 0) >= 2 ? pre : "details"; };

  const fields: FieldDef[] = [...found.entries()].map(([key, f]) => {
    const type = guessType(key, f.filters);
    const label = /[A-Z ]/.test(f.raw) ? f.raw.replace(/_/g, " ").trim() : humanize(key);
    return {
      key, section: sectionOf(key), type, required: !f.optional,
      label: { en: label, ur: label },
      ...(type === "cnic" ? { sensitive: true } : {}),
      ...(type === "date" ? {} : type === "textarea" ? { validation: { maxLength: 2000 } } : type === "text" ? { validation: { maxLength: 200 } } : {}),
    };
  });

  const sectionKeys = [...new Set(fields.map((f) => f.section))].sort((a, b) => (a === "details" ? 1 : b === "details" ? -1 : 0));
  const sections: SectionDef[] = (sectionKeys.length ? sectionKeys : ["details"]).map((k) => ({
    key: k, title: k === "details" ? { en: "Details", ur: "تفصیلات" } : { en: humanize(k), ur: humanize(k) },
  }));

  if (fields.some((f) => f.label.ur === f.label.en)) warnings.push("Question labels are in English only. Add Urdu labels in the builder (Fields tab) so Urdu users see Urdu questions.");
  return { sections, fields, clauses, languages: ur ? ["en", "ur"] : ["en"], warnings };
}

/** Entry point used by the upload action. */
export function importTemplateFile(name: string, buf: Buffer): ImportedParagraph[] {
  const lower = name.toLowerCase();
  if (lower.endsWith(".docx")) return parseDocx(buf);
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return parseText(buf.toString("utf8"));
  if (lower.endsWith(".doc")) throw new Error("Old .doc files aren't supported. In Word, use File → Save As → Word Document (.docx).");
  throw new Error("Upload a Word (.docx) or text (.txt) file.");
}
