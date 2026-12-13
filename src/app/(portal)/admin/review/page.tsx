import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Admin · Legal review" };
export const dynamic = "force-dynamic";

type Row = { id: string; version_number: number; status: string; submitted_at: string | null; approved_at: string | null; is_placeholder: boolean;
  document_templates: { jurisdiction: string; document_variants: { name_en: string; legal_documents: { name_en: string } } } };

export default async function ReviewQueue() {
  await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const { data } = await (await supabaseServer()).from("template_versions")
    .select("id,version_number,status,submitted_at,approved_at,is_placeholder,document_templates(jurisdiction,document_variants(name_en,legal_documents(name_en)))")
    .in("status", ["under_review", "approved"]).order("submitted_at", { ascending: true });
  const rows = (data ?? []) as unknown as Row[];
  const section = (status: string, title: string, empty: string) => {
    const list = rows.filter((r) => r.status === status);
    return (
      <Card><CardBody>
        <h2 className="mb-3 font-semibold text-navy-900">{title} <Badge>{list.length}</Badge></h2>
        {list.length ? (
          <ul className="divide-y divide-line text-sm">{list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <Link href={status === "under_review" ? `/admin/review/${r.id}` : `/admin/templates/version/${r.id}`} className="font-medium hover:underline">
                {r.document_templates.document_variants.legal_documents.name_en} · {r.document_templates.document_variants.name_en} · {r.document_templates.jurisdiction} · v{r.version_number}
              </Link>
              <span className="text-xs text-muted">{status === "under_review" ? `submitted ${r.submitted_at ? formatDate(r.submitted_at) : "—"}` : `approved ${r.approved_at ? formatDate(r.approved_at) : "—"} · ready to publish`}</span>
            </li>
          ))}</ul>
        ) : <p className="text-sm text-muted">{empty}</p>}
      </CardBody></Card>
    );
  };
  return (
    <div className="space-y-6">
      {section("under_review", "Awaiting legal review", "Nothing waiting for review.")}
      {section("approved", "Approved — awaiting publication", "No approved versions waiting.")}
    </div>
  );
}
