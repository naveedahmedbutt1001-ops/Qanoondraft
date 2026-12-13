"use client";
import { useActionState, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { uploadTemplateAction, type UploadState } from "@/app/(portal)/admin/templates/upload/actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export type Doc = { id: string; name_en: string; category: string; status: string };
const PROVINCES: [string, string][] = [["federal", "All Pakistan (federal)"], ["punjab", "Punjab"], ["sindh", "Sindh"], ["kpk", "Khyber Pakhtunkhwa"],
  ["balochistan", "Balochistan"], ["ict", "Islamabad Capital Territory"], ["ajk", "Azad Jammu & Kashmir"], ["gb", "Gilgit-Baltistan"]];

const select = "h-11 w-full rounded-lg border border-line bg-white px-3 text-sm";

export function UploadTemplateForm({ docs, categories, preselect }: { docs: Doc[]; categories: { id: string; name_en: string }[]; preselect?: string }) {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadTemplateAction, {});

  return (
    <form action={action} className="space-y-8">
      <DocumentPicker docs={docs} categories={categories} preselect={preselect} />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900"><Step n={2} />Upload the file</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FilePick name="file_en" label="English template (.docx or .txt)" required />
          <FilePick name="file_ur" label="Urdu template (optional)" />
        </div>
        <p className="text-xs text-muted">The Urdu file must have the same paragraphs in the same order, using the same {"{{placeholders}}"}.</p>
      </section>

      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <FileUp />}{pending ? "Reading your file…" : "Create template"}</Button>
        <p className="text-xs text-muted">Nothing goes live yet — you&apos;ll check it in the builder and publish when ready.</p>
      </div>
    </form>
  );
}

/** Step 1 of both "Upload a template" and "Generate with AI": which document, and where it applies. */
export function DocumentPicker({ docs, categories, preselect }: { docs: Doc[]; categories: { id: string; name_en: string }[]; preselect?: string }) {
  const [mode, setMode] = useState<"existing" | "new">(preselect || docs.length ? "existing" : "new");
  const byCat = docs.reduce<Record<string, Doc[]>>((m, d) => ((m[d.category] ??= []).push(d), m), {});
  return (
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900"><Step n={1} />Which document is this template for?</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["existing", "new"] as const).map((m) => (
            <label key={m} className={cn("cursor-pointer rounded-lg border px-4 py-3 text-sm", mode === m ? "border-navy-900 ring-1 ring-navy-900" : "border-line")}>
              <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
              <span className="font-medium text-navy-900">{m === "existing" ? "A document already in the library" : "A brand-new document"}</span>
              <span className="block text-xs text-muted">{m === "existing" ? "Adds a new version; the current live version stays until you publish this one." : "Creates the document (it shows as “Coming soon” until you publish)."}</span>
            </label>
          ))}
        </div>
        {mode === "existing" ? (
          <div><Label htmlFor="document_id">Document</Label>
            <select id="document_id" name="document_id" defaultValue={preselect ?? ""} required className={select}>
              <option value="" disabled>Choose a document…</option>
              {Object.entries(byCat).map(([cat, ds]) => (
                <optgroup key={cat} label={cat}>{ds.map((d) => <option key={d.id} value={d.id}>{d.name_en}{d.status !== "published" ? " (not live yet)" : ""}</option>)}</optgroup>
              ))}
            </select></div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <div><Label htmlFor="name_en">Name (English)</Label><Input id="name_en" name="name_en" required placeholder="e.g. Car Sale Agreement" /></div>
            <div><Label htmlFor="name_ur">Name (Urdu)</Label><Input id="name_ur" name="name_ur" required dir="rtl" lang="ur" className="font-urdu" placeholder="گاڑی کی فروخت کا معاہدہ" /></div>
            <div><Label htmlFor="category_id">Category</Label>
              <select id="category_id" name="category_id" required defaultValue="" className={select}>
                <option value="" disabled>Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
              </select></div>
          </div>
        )}
        <div className="max-w-sm"><Label htmlFor="jurisdiction">Where it applies</Label>
          <select id="jurisdiction" name="jurisdiction" defaultValue="federal" className={select}>{PROVINCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      </section>
  );
}

export const Step = ({ n }: { n: number }) => <span className="grid size-6 place-items-center rounded-full bg-navy-900 text-xs text-white">{n}</span>;

function FilePick({ name, label, required }: { name: string; label: string; required?: boolean }) {
  const [file, setFile] = useState<string>("");
  return (
    <label className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm",
      file ? "border-emerald-500 bg-emerald-50" : "border-line hover:border-navy-700")}>
      <FileUp className="size-6 text-navy-700" />
      <span className="font-medium text-navy-900">{label}</span>
      <span className="text-xs text-muted">{file || "Click to choose a file"}</span>
      <input type="file" name={name} required={required} accept=".docx,.txt" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
    </label>
  );
}
