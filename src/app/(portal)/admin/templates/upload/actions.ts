"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { buildFromParagraphs, importTemplateFile } from "@/lib/templates/docx-import";
import { createDraftVersion, readTarget } from "@/lib/templates/new-draft";

export type UploadState = { error?: string };
const MAX = 5 * 1024 * 1024;

async function fileBuffer(f: FormDataEntryValue | null): Promise<{ name: string; buf: Buffer } | null> {
  if (!f || typeof f === "string" || f.size === 0) return null;
  if (f.size > MAX) throw new Error(`"${f.name}" is larger than 5 MB.`);
  return { name: f.name, buf: Buffer.from(await f.arrayBuffer()) };
}

export async function uploadTemplateAction(_: UploadState, form: FormData): Promise<UploadState> {
  const account = await requireAdmin(["super_admin", "content_admin"]);
  const t = readTarget(form);
  if (!t.ok) return { error: t.error };

  // Read and convert the file(s) first, so a bad file never creates anything.
  let result;
  let fileName = "";
  try {
    const en = await fileBuffer(form.get("file_en"));
    if (!en) return { error: "Choose the English template file." };
    fileName = en.name;
    const ur = await fileBuffer(form.get("file_ur"));
    result = buildFromParagraphs(importTemplateFile(en.name, en.buf), ur ? importTemplateFile(ur.name, ur.buf) : undefined);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not read the file." };
  }

  const r = await createDraftVersion(await supabaseServer(), t.target,
    { sections: result.sections, fields: result.fields, clauses: result.clauses, languages: result.languages, formalities: {}, legalBasis: null },
    `Imported from ${fileName.slice(0, 80)} by ${account.profile?.full_name ?? "admin"}`);
  if (!r.ok) return { error: r.error };
  const q = new URLSearchParams({ imported: String(result.fields.length) });
  [...result.warnings, ...r.problems].slice(0, 6).forEach((n) => q.append("note", n.slice(0, 300)));
  redirect(`/admin/templates/version/${r.versionId}?${q}`);
}
