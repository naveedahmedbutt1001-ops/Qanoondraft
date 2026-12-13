import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { publishedOptions } from "@/lib/templates/load";
import { Card, CardBody } from "@/components/ui/primitives";
import { OptionPicker } from "@/components/forms/option-picker";

export default async function ChooseVariantPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const account = await getAccount();
  if (!account.canGenerate) redirect("/subscription");

  const db = await supabaseServer();
  const { data: doc } = await db.from("legal_documents").select("name_en,name_ur,description_en,publication_status,category_id").eq("slug", slug).maybeSingle();
  if (!doc) notFound();
  if (!account.canUseCategory(doc.category_id)) redirect(`/subscription?need=${doc.category_id}`);
  const options = await publishedOptions(db, slug);

  // Exactly one variant and one jurisdiction: go straight to the form.
  if (options.length === 1) redirect(`/create/${slug}/form?v=${options[0].version_id}`);

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/create" className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-900"><ArrowLeft className="size-4" />All documents</Link>
      <header>
        <h1 className="font-serif text-3xl text-navy-900">{doc.name_en}</h1>
        <p lang="ur" dir="rtl" className="text-lg text-muted">{doc.name_ur}</p>
        {doc.description_en && <p className="mt-2 text-muted">{doc.description_en}</p>}
      </header>
      {options.length ? (
        <OptionPicker slug={slug} options={options} />
      ) : (
        <Card><CardBody className="text-sm text-muted">
          This document is not available yet. It will appear once a template has been approved by our legal reviewers.
        </CardBody></Card>
      )}
    </div>
  );
}
