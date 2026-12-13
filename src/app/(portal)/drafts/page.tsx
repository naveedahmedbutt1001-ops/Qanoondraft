import Link from "next/link";
import { FileClock, Trash2 } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { deleteDraftAction } from "../my-documents/actions";

export const metadata = { title: "Saved drafts" };

export default async function DraftsPage() {
  const account = await getAccount();
  const supabase = await supabaseServer();
  const { data } = await supabase.from("saved_drafts")
    .select("id,title,updated_at,current_step,legal_documents(slug,name_en)")
    .eq("user_id", account.user.id)
    .order("updated_at", { ascending: false }).limit(50);
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Saved drafts</h1>
      <Card>
        {data?.length ? (
          <ul className="divide-y divide-line">
            {data.map((d) => {
              const doc = d.legal_documents as unknown as { slug: string; name_en: string } | null;
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <FileClock className="size-5 text-gold-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{d.title}</p>
                    <p className="text-xs text-muted">{doc?.name_en} · step {d.current_step + 1} · saved {formatDate(d.updated_at)}</p>
                  </div>
                  {account.canGenerate && doc && (
                    <Button asChild size="sm"><Link href={`/create/${doc.slug}/form?draft=${d.id}`}>Continue</Link></Button>
                  )}
                  <form action={deleteDraftAction}>
                    <input type="hidden" name="id" value={d.id} />
                    <Button size="sm" variant="ghost" aria-label={`Delete draft ${d.title}`}><Trash2 className="text-red-700" /></Button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p-10 text-center text-sm text-muted">Forms you start are saved here automatically. <Link href="/create" className="font-medium text-navy-800 underline">Start a document</Link></p>
        )}
      </Card>
      {!account.canGenerate && !!data?.length && <p className="text-sm text-muted">Renew your subscription to continue these drafts.</p>}
    </div>
  );
}
