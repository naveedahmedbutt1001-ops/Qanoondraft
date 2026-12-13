import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { CategoryForm, DocumentForm } from "@/components/admin/catalogue-forms";

export const metadata = { title: "Admin · Catalogue" };
export const dynamic = "force-dynamic";

const TONE = { published: "success", awaiting_review: "warning", coming_soon: "neutral", unpublished: "danger" } as const;

export default async function AdminCatalogue() {
  await requireAdmin(["super_admin", "content_admin"]);
  const db = await supabaseServer();
  const [{ data: cats }, { data: docs }] = await Promise.all([
    db.from("document_categories").select("*").order("sort_order"),
    db.from("legal_documents").select("id,category_id,slug,name_en,publication_status,sort_order").order("sort_order"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Categories &amp; documents</h1>
        <p className="mt-1 text-sm text-muted">Categories group the library (e.g. &ldquo;Property&rdquo;). Each document needs a template before customers can use it — add one with <Link href="/admin/templates/upload" className="underline">Upload a template</Link>.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="new-category" className="scroll-mt-6"><CardBody>
          <h2 className="mb-4 font-semibold text-navy-900">Add a category</h2>
          <CategoryForm />
        </CardBody></Card>
        <Card><CardBody>
          <h2 className="mb-4 font-semibold text-navy-900">Add a document</h2>
          <p className="mb-4 text-xs text-muted">New documents start as &ldquo;Coming soon&rdquo; with one &ldquo;Standard&rdquo; variation. They go live only when a reviewed template is published.</p>
          <DocumentForm categories={(cats ?? []).map((c) => ({ id: c.id, name_en: c.name_en }))} />
        </CardBody></Card>
      </div>

      {(cats ?? []).map((c) => (
        <Card key={c.id}><CardBody>
          <details>
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span className="font-semibold text-navy-900">{c.name_en} <span lang="ur" className="ms-2 text-sm font-normal text-muted">{c.name_ur}</span>
                {!c.is_active && <Badge tone="danger" className="ms-2">inactive</Badge>}</span>
              <span className="text-xs text-navy-800">Edit category</span>
            </summary>
            <div className="mt-4 border-t border-line pt-4"><CategoryForm cat={c} /></div>
          </details>
          <ul className="mt-4 divide-y divide-line text-sm">
            {(docs ?? []).filter((d) => d.category_id === c.id).map((d) => (
              <li key={d.id} className="flex items-center justify-between py-2">
                <Link href={`/admin/catalogue/documents/${d.id}`} className="hover:underline">{d.name_en}</Link>
                <span className="flex items-center gap-3">
                  <Badge tone={TONE[d.publication_status as keyof typeof TONE]}>{d.publication_status.replace("_", " ")}</Badge>
                  <Link href={`/admin/templates/${d.id}`} className="text-xs text-navy-800 underline">Templates</Link>
                  <Link href={`/admin/templates/upload?document=${d.id}`} className="text-xs text-navy-800 underline">Upload</Link>
                </span>
              </li>
            ))}
          </ul>
        </CardBody></Card>
      ))}
    </div>
  );
}
