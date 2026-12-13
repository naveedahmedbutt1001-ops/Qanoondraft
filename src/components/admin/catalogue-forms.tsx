"use client";
import { useActionState } from "react";
import { saveCategoryAction, saveDocumentAction, saveVariantAction, type CatState } from "@/app/(portal)/admin/catalogue/actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

const ICONS = ["file-text", "stamp", "file-signature", "home", "mail-warning", "landmark", "briefcase", "users", "badge-check"];

function F({ label, name, defaultValue, ur, required, type = "text", help, placeholder }: { label: string; name: string; defaultValue?: string | number | null; ur?: boolean; required?: boolean; type?: string; help?: string; placeholder?: string }) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} dir={ur ? "rtl" : undefined} lang={ur ? "ur" : undefined} className={ur ? "font-urdu" : ""} />
      {help && <p className="mt-1 text-xs text-muted">{help}</p>}
    </div>
  );
}
const SLUG_HELP = "Optional — filled in from the English name if left empty.";
const Status = ({ s }: { s: CatState }) => (s.error ? <Alert tone="error">{s.error}</Alert> : s.ok ? <Alert tone="success">{s.ok}</Alert> : null);

type Cat = { id: string; slug: string; name_en: string; name_ur: string; description_en: string | null; description_ur: string | null; icon: string; sort_order: number; is_active: boolean };

export function CategoryForm({ cat }: { cat?: Cat }) {
  const [s, action, pending] = useActionState<CatState, FormData>(saveCategoryAction, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={cat?.id ?? ""} />
      <F label="Name (English)" name="name_en" defaultValue={cat?.name_en} required />
      <F label="Name (Urdu)" name="name_ur" defaultValue={cat?.name_ur} ur required />
      <F label="Web address" name="slug" defaultValue={cat?.slug} help={SLUG_HELP} placeholder="e.g. banking" />
      <div><Label htmlFor="icon">Icon</Label>
        <select id="icon" name="icon" defaultValue={cat?.icon ?? "file-text"} className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">{ICONS.map((i) => <option key={i}>{i}</option>)}</select></div>
      <F label="Description (English)" name="description_en" defaultValue={cat?.description_en} />
      <F label="Description (Urdu)" name="description_ur" defaultValue={cat?.description_ur} ur />
      <F label="Position in list" name="sort_order" type="number" defaultValue={cat?.sort_order ?? 0} help="Lower numbers appear first." />
      <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="is_active" defaultChecked={cat?.is_active ?? true} className="size-4 accent-navy-900" />Show on the website</label>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" disabled={pending}>{cat ? "Save category" : "Create category"}</Button><Status s={s} /></div>
    </form>
  );
}

type Doc = { id: string; category_id: string; slug: string; name_en: string; name_ur: string; description_en: string | null; description_ur: string | null; icon: string; sort_order: number; publication_status: string; stamp_paper_minor?: number | null };

export function DocumentForm({ doc, categories }: { doc?: Doc; categories: { id: string; name_en: string }[] }) {
  const [s, action, pending] = useActionState<CatState, FormData>(saveDocumentAction, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={doc?.id ?? ""} />
      <F label="Name (English)" name="name_en" defaultValue={doc?.name_en} required />
      <F label="Name (Urdu)" name="name_ur" defaultValue={doc?.name_ur} ur required />
      <F label="Web address" name="slug" defaultValue={doc?.slug} help={SLUG_HELP} placeholder="e.g. bank-account-authority" />
      <div><Label htmlFor="category_id">Category</Label>
        <select id="category_id" name="category_id" defaultValue={doc?.category_id ?? ""} required className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">
          <option value="">Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></div>
      <F label="Short description (English)" name="description_en" defaultValue={doc?.description_en} />
      <F label="Short description (Urdu)" name="description_ur" defaultValue={doc?.description_ur} ur />
      <div><Label htmlFor="icon">Icon</Label>
        <select id="icon" name="icon" defaultValue={doc?.icon ?? "file-text"} className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">{ICONS.map((i) => <option key={i}>{i}</option>)}</select></div>
      <F label="Position in list" name="sort_order" type="number" defaultValue={doc?.sort_order ?? 0} help="Lower numbers appear first." />
      <F label="Stamp paper value (PKR)" name="stamp_paper" type="number" defaultValue={doc?.stamp_paper_minor != null ? doc.stamp_paper_minor / 100 : ""}
        placeholder="e.g. 1200" help="For the posted-copy package. Leave empty if the included stamp paper (PKR 300) is enough; a higher value is added to the customer's price." />
      {doc && (
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="unpublished" defaultChecked={doc.publication_status === "unpublished"} className="mt-0.5 size-4 accent-navy-900" />
          <span>Hide from the library (overrides template status — use to withdraw a document quickly)</span>
        </label>
      )}
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" disabled={pending}>{doc ? "Save document" : "Create document"}</Button><Status s={s} /></div>
    </form>
  );
}

type Variant = { id: string; slug: string; name_en: string; name_ur: string; description_en: string | null; description_ur: string | null; sort_order: number; is_active: boolean };

export function VariantForm({ documentId, variant }: { documentId: string; variant?: Variant }) {
  const [s, action, pending] = useActionState<CatState, FormData>(saveVariantAction, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={variant?.id ?? ""} />
      <input type="hidden" name="legal_document_id" value={documentId} />
      <F label="Name (English)" name="name_en" defaultValue={variant?.name_en} required />
      <F label="Name (Urdu)" name="name_ur" defaultValue={variant?.name_ur} ur required />
      <F label="Web address" name="slug" defaultValue={variant?.slug} help={SLUG_HELP} />
      <F label="Position in list" name="sort_order" type="number" defaultValue={variant?.sort_order ?? 0} />
      <F label="Description (English)" name="description_en" defaultValue={variant?.description_en} />
      <F label="Description (Urdu)" name="description_ur" defaultValue={variant?.description_ur} ur />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={variant?.is_active ?? true} className="size-4 accent-navy-900" />Active</label>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" size="sm" disabled={pending}>{variant ? "Save variation" : "Add variation"}</Button><Status s={s} /></div>
    </form>
  );
}
