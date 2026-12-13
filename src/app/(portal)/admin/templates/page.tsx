import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Badge, Card, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Admin · Templates" };
export const dynamic = "force-dynamic";

type Row = { id: string; name_en: string; publication_status: string;
  document_variants: { document_templates: { jurisdiction: string; template_versions: { status: string }[] }[] }[] };

export default async function AdminTemplates({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const { q = "" } = await searchParams;
  let query = (await supabaseServer()).from("legal_documents")
    .select("id,name_en,publication_status,document_variants(document_templates(jurisdiction,template_versions(status)))").order("name_en");
  if (q) query = query.ilike("name_en", `%${q.slice(0, 60).replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  const { data } = await query;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-navy-900">Templates</h1>
          <p className="mt-1 text-sm text-muted">Open a document to edit its template, or upload a new one from Word.</p>
        </div>
        <Button asChild><Link href="/admin/templates/upload">Upload a template</Link></Button>
      </div>
      <form className="flex gap-2"><Input name="q" defaultValue={q} placeholder="Find a document" className="max-w-sm" aria-label="Find a document" /><Button variant="outline">Search</Button></form>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Document</th><th className="px-4 py-3">Library status</th><th className="px-4 py-3">Templates (province)</th><th className="px-4 py-3">Versions by status</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {((data ?? []) as unknown as Row[]).map((d) => {
              const templates = d.document_variants.flatMap((v) => v.document_templates);
              const counts: Record<string, number> = {};
              templates.flatMap((t) => t.template_versions).forEach((v) => { counts[v.status] = (counts[v.status] ?? 0) + 1; });
              return (
                <tr key={d.id} className="hover:bg-navy-50/50">
                  <td className="px-4 py-3"><Link href={`/admin/templates/${d.id}`} className="font-medium text-navy-900 hover:underline">{d.name_en}</Link></td>
                  <td className="px-4 py-3"><Badge tone={d.publication_status === "published" ? "success" : "neutral"}>{d.publication_status.replace("_", " ")}</Badge></td>
                  <td className="px-4 py-3 text-muted">{templates.map((t) => t.jurisdiction).join(", ") || "—"}</td>
                  <td className="px-4 py-3">{Object.entries(counts).map(([s, n]) => <Badge key={s} className="me-1">{s.replace("_", " ")} {n}</Badge>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
