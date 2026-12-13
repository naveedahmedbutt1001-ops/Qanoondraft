import { referencedFields } from "./conditions";
import type { TemplateDefinition } from "./types";

/**
 * Static checks the admin template builder runs before a version can be
 * submitted for legal review. Catches configuration mistakes, not legal ones.
 */
export function lintTemplate(tpl: TemplateDefinition): string[] {
  const problems: string[] = [];
  const keys = new Set(tpl.fields.map((f) => f.key));
  const sectionKeys = new Set(tpl.sections.map((s) => s.key));
  const repeatSections = new Set(tpl.sections.filter((s) => s.repeat).map((s) => s.key));

  const dupes = tpl.fields.map((f) => f.key).filter((k, i, a) => a.indexOf(k) !== i);
  if (dupes.length) problems.push(`Duplicate field keys: ${[...new Set(dupes)].join(", ")}`);

  const dupClauses = tpl.clauses.map((c) => c.key).filter((k, i, a) => a.indexOf(k) !== i);
  if (dupClauses.length) problems.push(`Duplicate clause keys: ${[...new Set(dupClauses)].join(", ")}`);
  const dupSections = tpl.sections.map((s) => s.key).filter((k, i, a) => a.indexOf(k) !== i);
  if (dupSections.length) problems.push(`Duplicate section keys: ${[...new Set(dupSections)].join(", ")}`);

  for (const f of tpl.fields) {
    if (!sectionKeys.has(f.section)) problems.push(`Field "${f.key}" is in unknown section "${f.section}"`);
    if ((f.type === "select" || f.type === "radio") && !f.options?.length) problems.push(`Field "${f.key}" needs options`);
    for (const ref of [...referencedFields(f.showWhen), ...referencedFields(f.requiredWhen)]) {
      if (!keys.has(ref)) problems.push(`Field "${f.key}" condition references unknown field "${ref}"`);
    }
  }

  for (const c of tpl.clauses) {
    for (const lang of tpl.languages) {
      const body = c.body[lang];
      if (body === undefined) { problems.push(`Clause "${c.key}" is missing ${lang} text`); continue; }
      for (const m of body.matchAll(/\{\{\s*([a-zA-Z_][\w]*)\??\s*(?:\|[^}]*)?\}\}/g)) {
        if (!keys.has(m[1])) problems.push(`Clause "${c.key}" (${lang}) uses unknown placeholder "${m[1]}"`);
      }
    }
    if (c.repeatOver && !repeatSections.has(c.repeatOver)) problems.push(`Clause "${c.key}" repeats over non-repeating section "${c.repeatOver}"`);
    for (const ref of referencedFields(c.includeWhen)) {
      if (!keys.has(ref)) problems.push(`Clause "${c.key}" condition references unknown field "${ref}"`);
    }
  }
  return problems;
}
