import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { DocumentForm, VariantForm } from "@/components/admin/catalogue-forms";

export const dynamic = "force-dynamic";

export default async function AdminDocument({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(["super_admin", "content_admin"]);
  const { id } = await params;
  const db = await supabaseServer();
  const [{ data: doc }, { data: cats }, { data: variants }] = await Promise.all([
    db.from("legal_documents").select("*").eq("id", id).maybeSingle(),
    db.from("document_categories").select("id,name_en").order("sort_order"),
    db.from("document_variants").select("*").eq("legal_document_id", id).order("sort_order"),
  ]);
  if (!doc) notFound();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl text-navy-900">{doc.name_en}</h1>
        <div className="flex items-center gap-3"><Badge>{doc.publication_status.replace("_", " ")}</Badge>
          <Link href={`/admin/templates/${doc.id}`} className="text-sm text-navy-800 underline">Manage templates →</Link></div>
      </div>
      <Card><CardBody><DocumentForm doc={doc} categories={cats ?? []} /></CardBody></Card>
      <Card><CardBody>
        <h2 className="mb-1 font-semibold text-navy-900">Variations</h2>
        <p className="mb-4 text-sm text-muted">E.g. Special / General / Irrevocable, or Residential / Commercial. Each variation has its own templates, fields and clauses per province.</p>
        <div className="space-y-4">
          {(variants ?? []).map((v) => (
            <details key={v.id} className="rounded-lg border border-line p-4">
              <summary className="cursor-pointer text-sm font-medium">{v.name_en} <span className="text-muted">({v.slug})</span>{!v.is_active && <Badge tone="danger" className="ms-2">inactive</Badge>}</summary>
              <div className="mt-4"><VariantForm documentId={doc.id} variant={v} /></div>
            </details>
          ))}
          <div className="rounded-lg border border-dashed border-line p-4">
            <p className="mb-3 text-sm font-medium">Add a variation</p>
            <VariantForm documentId={doc.id} />
          </div>
        </div>
      </CardBody></Card>
    </div>
  );
}
