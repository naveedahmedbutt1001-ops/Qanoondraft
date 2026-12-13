import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { listConnections } from "@/lib/ai/store";
import { Card, CardBody } from "@/components/ui/primitives";
import { AiTemplateForm } from "@/components/admin/ai-admin";

export const metadata = { title: "Admin · Generate a template with AI" };
export const dynamic = "force-dynamic";

export default async function AiTemplatePage({ searchParams }: { searchParams: Promise<{ document?: string }> }) {
  await requireAdmin(["super_admin", "content_admin"]);
  const { document } = await searchParams;
  const db = await supabaseServer();
  const [{ data: cats }, { data: docs }, conns] = await Promise.all([
    db.from("document_categories").select("id,name_en").order("sort_order"),
    db.from("legal_documents").select("id,name_en,publication_status,document_categories(name_en)").order("name_en"),
    listConnections().catch(() => []),
  ]);
  const list = ((docs ?? []) as unknown as { id: string; name_en: string; publication_status: string; document_categories: { name_en: string } | null }[])
    .map((d) => ({ id: d.id, name_en: d.name_en, status: d.publication_status, category: d.document_categories?.name_en ?? "Other" }));
  const conn = conns.find((c) => c.is_default && c.is_active) ?? conns.find((c) => c.is_active);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Generate a template with AI</h1>
        <p className="mt-1 text-sm text-muted">
          Describe a document and AI writes a complete bilingual template — questions, English and Urdu clauses — as a draft for you to check and publish.
          {conn ? <> Using <b>{conn.label}</b> (<code>{conn.model}</code>).</> : <> <Link href="/admin/ai" className="underline">Add an AI connection</Link> first.</>}
        </p>
      </div>
      <Card><CardBody><AiTemplateForm docs={list} categories={cats ?? []} preselect={document} ready={!!conn} /></CardBody></Card>
      <p className="text-xs text-muted">AI can make legal mistakes. Treat the result as a first draft: check every clause (and the Urdu) before publishing, ideally with a lawyer.</p>
    </div>
  );
}
