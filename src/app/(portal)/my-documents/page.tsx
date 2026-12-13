import Link from "next/link";
import { FileText } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Badge, Card, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My documents" };

/**
 * Document history. Available to expired users too (RLS lets owners read
 * their rows regardless of subscription). Download, print, duplicate,
 * other-language and delete actions live on the document page.
 */
export default async function MyDocumentsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; deleted?: string; error?: string }> }) {
  const { q, category, deleted, error } = await searchParams;
  const supabase = await supabaseServer();
  const { data: categories } = await supabase.from("document_categories").select("id,slug,name_en").order("sort_order");
  let query = supabase.from("generated_documents")
    .select("id,title,language,created_at,source,category_id,legal_documents(name_en,category_id),document_categories(name_en)")
    .order("created_at", { ascending: false }).limit(50);
  if (q) query = query.ilike("title", `%${q.slice(0, 80).replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  const cat = categories?.find((c) => c.slug === category);
  if (cat) query = query.eq("category_id", cat.id);
  const { data } = await query;

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">My documents</h1>
      {deleted && <Alert tone="success">Document deleted.</Alert>}
      {error && <Alert tone="error">That action couldn&apos;t be completed. Please try again.</Alert>}
      <form className="flex flex-wrap gap-3">
        <Input name="q" defaultValue={q} placeholder="Search by title" className="max-w-xs" aria-label="Search by title" />
        <select name="category" defaultValue={category ?? ""} aria-label="Filter by category" className="h-11 rounded-lg border border-line bg-white px-3 text-sm">
          <option value="">All categories</option>
          {categories?.map((c) => <option key={c.slug} value={c.slug}>{c.name_en}</option>)}
        </select>
        <Button type="submit" variant="outline">Filter</Button>
      </form>
      <Card>
        {data?.length ? (
          <ul className="divide-y divide-line">
            {data.map((d) => (
              <li key={d.id}><Link href={`/my-documents/${d.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-navy-50/50">
                <FileText className="size-5 text-gold-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.title}</p>
                  <p className="text-xs text-muted">{d.source === "ai" ? `AI draft · ${(d.document_categories as unknown as { name_en: string } | null)?.name_en ?? ""}` : (d.legal_documents as unknown as { name_en: string } | null)?.name_en} · {formatDate(d.created_at)}</p>
                </div>
                <Badge>{d.language === "ur" ? "اردو" : "English"}</Badge>
              </Link></li>
            ))}
          </ul>
        ) : (
          <div className="p-10 text-center text-sm text-muted">
            No documents yet. <Link href="/create" className="font-medium text-navy-800 underline">Browse the library</Link>
          </div>
        )}
      </Card>
    </div>
  );
}
