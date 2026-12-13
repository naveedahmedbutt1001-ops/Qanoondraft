import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { listLibrary } from "@/lib/catalog/queries";
import { LibraryView } from "@/components/library/library-view";
import { getAccount } from "@/lib/account";
import { Alert } from "@/components/ui/primitives";
import { Sparkles } from "lucide-react";
import { aiDraftingStatus } from "@/lib/documents/ai-docs";

export const metadata = { title: "All documents" };

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const sp = await searchParams;
  const account = await getAccount();
  const db = await supabaseServer();
  const [{ categories, docs, activeCategory }, ai] = await Promise.all([listLibrary(db, sp), aiDraftingStatus(db, account.access)]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-3xl text-navy-900">All documents</h1>
        {ai.enabled.length > 0 && (
          <Link href="/create/ai" className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500 bg-white px-3 py-2 text-sm font-medium text-navy-900 hover:bg-gold-500/10">
            <Sparkles className="size-4 text-gold-600" />Can&apos;t find it? Draft with AI
          </Link>
        )}
      </div>
      {!account.canGenerate ? (
        <Alert tone="warning">You can browse the library, but you need a plan to create documents. <Link href="/subscription" className="font-medium underline">See plans</Link></Alert>
      ) : !account.access.all && (
        <Alert tone="info">Your plan covers some categories. Documents marked <b>Unlock with a plan</b> need another plan or the full plan. <Link href="/subscription" className="font-medium underline">See plans</Link></Alert>
      )}
      <LibraryView base="/create" categories={categories} docs={docs} active={activeCategory} q={sp.q}
        isLocked={(d) => !account.canUseCategory(d.category_id)}
        createHref={(d) => (account.canUseCategory(d.category_id) ? `/create/${d.slug}` : `/subscription?need=${d.category_id}`)} />
    </div>
  );
}
