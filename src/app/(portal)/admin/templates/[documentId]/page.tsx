import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Badge, Card, CardBody, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { JURISDICTION_LABELS } from "@/lib/templates/load";
import { formatDate } from "@/lib/utils";
import { createTemplateAction, newVersionAction } from "../actions";

export const dynamic = "force-dynamic";
const TONE = { draft: "neutral", under_review: "warning", approved: "gold", published: "success", archived: "neutral" } as const;

type Version = { id: string; version_number: number; status: keyof typeof TONE; is_placeholder: boolean; created_at: string; published_at: string | null; change_notes: string | null };
type Template = { id: string; jurisdiction: keyof typeof JURISDICTION_LABELS; published_version_id: string | null; template_versions: Version[] };
type Variant = { id: string; name_en: string; slug: string; document_templates: Template[] };

export default async function DocumentTemplates({ params, searchParams }: { params: Promise<{ documentId: string }>; searchParams: Promise<{ error?: string }> }) {
  const account = await requireAdmin(["super_admin", "content_admin", "legal_reviewer"]);
  const [{ documentId }, { error }] = await Promise.all([params, searchParams]);
  const { data: doc } = await (await supabaseServer()).from("legal_documents")
    .select("id,name_en,name_ur,document_variants(id,name_en,slug,document_templates(id,jurisdiction,published_version_id,template_versions(id,version_number,status,is_placeholder,created_at,published_at,change_notes)))")
    .eq("id", documentId).maybeSingle();
  if (!doc) notFound();
  const variants = doc.document_variants as unknown as Variant[];
  const canEdit = account.roles.some((r) => r === "super_admin" || r === "content_admin");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl text-navy-900">{doc.name_en} <span lang="ur" className="ms-2 text-lg text-muted">{doc.name_ur}</span></h1>
        {canEdit && <Link href={`/admin/catalogue/documents/${doc.id}`} className="text-sm text-navy-800 underline">Edit document & variations</Link>}
      </div>
      {error && <Alert tone="error">{error}</Alert>}

      {variants.map((v) => (
        <Card key={v.id}><CardBody className="space-y-4">
          <h2 className="font-semibold text-navy-900">Variation: {v.name_en}</h2>
          {v.document_templates.length === 0 && <p className="text-sm text-muted">No templates yet.</p>}
          {v.document_templates.map((t) => {
            const versions = [...t.template_versions].sort((a, b) => b.version_number - a.version_number);
            return (
              <div key={t.id} className="rounded-lg border border-line">
                <div className="flex items-center justify-between border-b border-line bg-navy-50/50 px-4 py-2">
                  <p className="text-sm font-medium">{JURISDICTION_LABELS[t.jurisdiction].en}</p>
                  {canEdit && versions[0] && (
                    <form action={newVersionAction}>
                      <input type="hidden" name="template" value={t.id} /><input type="hidden" name="from" value={versions[0].id} />
                      <Button size="sm" variant="outline"><Plus />New version from v{versions[0].version_number}</Button>
                    </form>
                  )}
                </div>
                <ul className="divide-y divide-line text-sm">
                  {versions.map((ver) => (
                    <li key={ver.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                      <span className="flex items-center gap-2">
                        <Link href={`/admin/templates/version/${ver.id}`} className="font-medium hover:underline">v{ver.version_number}</Link>
                        <Badge tone={TONE[ver.status]}>{ver.status.replace("_", " ")}</Badge>
                        {ver.id === t.published_version_id && <Badge tone="success">live</Badge>}
                        {ver.is_placeholder && <Badge tone="danger">placeholder</Badge>}
                        {ver.change_notes && <span className="text-xs text-muted">{ver.change_notes}</span>}
                      </span>
                      <span className="text-xs text-muted">{ver.published_at ? `published ${formatDate(ver.published_at)}` : `created ${formatDate(ver.created_at)}`}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {canEdit && (
            <form action={createTemplateAction} className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <input type="hidden" name="variant" value={v.id} /><input type="hidden" name="document" value={doc.id} />
              <div>
                <Label htmlFor={`j-${v.id}`}>New template for province</Label>
                <select id={`j-${v.id}`} name="jurisdiction" className="h-10 rounded-lg border border-line bg-white px-3 text-sm">
                  {Object.entries(JURISDICTION_LABELS).filter(([j]) => !v.document_templates.some((t) => t.jurisdiction === j))
                    .map(([j, l]) => <option key={j} value={j}>{l.en}</option>)}
                </select>
              </div>
              <Button size="sm"><Plus />Create template</Button>
            </form>
          )}
        </CardBody></Card>
      ))}
    </div>
  );
}
