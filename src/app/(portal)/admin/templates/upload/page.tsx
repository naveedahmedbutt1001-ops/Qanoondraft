import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/primitives";
import { UploadTemplateForm } from "@/components/admin/upload-template-form";

export const metadata = { title: "Admin · Upload a template" };
export const dynamic = "force-dynamic";

const EXAMPLES: [string, string][] = [
  ["{{tenant_name}}", "a short answer"],
  ["{{tenant_cnic}}", "CNIC box with 12345-1234567-1 format check"],
  ["{{agreement_date|date}}", "date picker, printed as 1 December 2026"],
  ["{{monthly_rent|amount}}", "amount in rupees, printed as 50,000"],
  ["{{monthly_rent|words}}", "the same amount in words (Fifty Thousand)"],
  ["{{tenant_phone}} / {{tenant_email}}", "phone and email checks"],
  ["{{property_address}}", "a larger text box"],
  ["{{witness_name?}}", "the ? makes it optional"],
];

export default async function UploadTemplatePage({ searchParams }: { searchParams: Promise<{ document?: string }> }) {
  await requireAdmin(["super_admin", "content_admin"]);
  const { document } = await searchParams;
  const db = await supabaseServer();
  const [{ data: cats }, { data: docs }] = await Promise.all([
    db.from("document_categories").select("id,name_en").order("sort_order"),
    db.from("legal_documents").select("id,name_en,publication_status,document_categories(name_en)").order("name_en"),
  ]);
  const list = ((docs ?? []) as unknown as { id: string; name_en: string; publication_status: string; document_categories: { name_en: string } | null }[])
    .map((d) => ({ id: d.id, name_en: d.name_en, status: d.publication_status, category: d.document_categories?.name_en ?? "Other" }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Upload a template</h1>
        <p className="mt-1 text-sm text-muted">Write the document in Word as you normally would, put <code>{"{{double_braces}}"}</code> wherever a detail should be filled in, and upload it. We turn it into a step-by-step form automatically.</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card><CardBody><UploadTemplateForm docs={list} categories={cats ?? []} preselect={document} /></CardBody></Card>
        <Card className="h-fit"><CardBody className="space-y-4 text-sm">
          <h2 className="font-semibold text-navy-900">How to prepare your Word file</h2>
          <ol className="list-decimal space-y-2 ps-5 text-ink">
            <li>Use Word&apos;s <b>Title</b> style for the document name (or make it the first line).</li>
            <li>Use <b>Heading</b> styles (or short ALL-CAPS lines) for headings.</li>
            <li>Use Word&apos;s numbered list for numbered clauses.</li>
            <li>Type a placeholder wherever a detail goes. The name decides the kind of question:</li>
          </ol>
          <ul className="space-y-1.5 rounded-lg bg-navy-50 p-3 text-xs">
            {EXAMPLES.map(([code, text]) => <li key={code}><code className="font-semibold text-navy-900">{code}</code> — {text}</li>)}
          </ul>
          <p className="text-xs text-muted">Use the same placeholder twice and it&apos;s asked only once. Words like <i>name, cnic, date, amount, rent, phone, email, address</i> in the placeholder pick the right question type. You can fine-tune everything afterwards.</p>
          <a href="/api/admin/sample-template" className="inline-flex items-center gap-1 font-medium text-navy-800 underline">Download a sample Word file</a>
        </CardBody></Card>
      </div>
    </div>
  );
}
