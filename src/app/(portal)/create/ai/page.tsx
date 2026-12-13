import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { getAccount } from "@/lib/account";
import { supabaseServer } from "@/lib/supabase/server";
import { aiDraftingStatus } from "@/lib/documents/ai-docs";
import { AiDraftForm } from "@/components/forms/ai-draft-form";
import { Alert, Card, CardBody } from "@/components/ui/primitives";

export const metadata = { title: "Draft with AI" };
export const dynamic = "force-dynamic";

export default async function AiDraftPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const account = await getAccount();
  const s = await aiDraftingStatus(await supabaseServer(), account.access);
  const remaining = Math.max(0, s.limit - s.used);

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/create" className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-900"><ArrowLeft className="size-4" />All documents</Link>
      <div>
        <h1 className="flex items-center gap-2 font-serif text-3xl text-navy-900"><Sparkles className="size-7 text-gold-600" />Draft with AI</h1>
        <p className="mt-1 text-muted">Can&apos;t find the document you need in the library? Describe it and our AI assistant will draft it in English or Urdu. You can then send it to your own lawyer for review.</p>
      </div>
      {s.enabled.length === 0 ? (
        <Alert tone="info">AI drafting isn&apos;t available yet. Please choose a document from the library.</Alert>
      ) : s.mine.length === 0 ? (
        <Alert tone="info">AI drafting is available for {s.enabled.map((c) => c.name_en).join(", ")} — <Link href="/subscription" className="underline">get a plan that includes it</Link>.</Alert>
      ) : s.limit <= 0 ? (
        <Alert tone="info">Your plan doesn&apos;t include AI drafts. <Link href="/subscription" className="underline">See plans</Link>.</Alert>
      ) : (
        <>
          {remaining === 0 && <Alert tone="warning">You&apos;ve used all {s.limit} AI drafts included this month. The allowance resets on the 1st.</Alert>}
          <Card><CardBody><AiDraftForm categories={s.mine} preselect={category} remaining={remaining} /></CardBody></Card>
        </>
      )}
    </div>
  );
}
