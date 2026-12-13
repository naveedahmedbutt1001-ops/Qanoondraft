import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { listConnections } from "@/lib/ai/store";
import { CategoryAiToggles, Connections } from "@/components/admin/ai-admin";
import { Alert, Card, CardBody } from "@/components/ui/primitives";

export const metadata = { title: "Admin · AI" };
export const dynamic = "force-dynamic";

export default async function AiAdminPage() {
  const account = await requireAdmin(["super_admin", "content_admin"]);
  const isSuper = account.roles.includes("super_admin");
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  let error: string | null = null;
  const [conns, { data: cats }, usage] = await Promise.all([
    listConnections().catch((e) => { error = String(e?.message ?? e); return []; }),
    (await supabaseServer()).from("document_categories").select("id,name_en,ai_user_drafting").eq("is_active", true).order("sort_order"),
    supabaseAdmin().from("ai_generations").select("kind,status").gte("created_at", monthStart).then((r) => r.data ?? [], () => []),
  ]);
  const count = (k: string) => usage.filter((u) => u.kind === k && u.status === "ok").length;
  const failed = usage.filter((u) => u.status === "error" && u.kind !== "test").length;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">AI connections</h1>
        <p className="mt-1 text-sm text-muted">Connect ChatGPT, Claude, Gemini or another AI service. It&apos;s used to <Link href="/admin/templates/ai" className="underline">generate templates</Link> and, in the categories you choose, to let subscribers draft documents that aren&apos;t in the library.</p>
      </div>
      {error && <Alert tone="error">Could not load AI connections: {error}. Has migration 0009_plans_and_ai.sql been run, and is SUPABASE_SERVICE_ROLE_KEY set?</Alert>}

      <section className="space-y-3">
        <h2 className="font-semibold text-navy-900">Connections</h2>
        <Connections items={conns} canEdit={isSuper} />
        <p className="text-xs text-muted">The <b>default</b> connection is used for everything. Each request is billed by your AI provider to your account with them.</p>
      </section>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_260px]">
        <Card><CardBody>
          <h2 className="font-semibold text-navy-900">AI drafting for subscribers</h2>
          <p className="mt-1 text-sm text-muted">Switch on the categories where subscribers may describe a document and have AI draft it. They need a plan that covers the category; each plan sets how many AI drafts a month it includes (Plans &amp; payments). AI drafts are clearly marked as not reviewed and can be sent to a lawyer like any other document.</p>
          <div className="mt-3"><CategoryAiToggles categories={cats ?? []} canEdit={isSuper} /></div>
        </CardBody></Card>
        <Card className="h-fit"><CardBody className="space-y-2 text-sm">
          <h2 className="font-semibold text-navy-900">This month</h2>
          <p className="flex justify-between"><span>Subscriber AI drafts</span><b>{count("user_document")}</b></p>
          <p className="flex justify-between"><span>Templates generated</span><b>{count("admin_template")}</b></p>
          <p className="flex justify-between"><span>Failed requests</span><b className={failed ? "text-red-700" : ""}>{failed}</b></p>
        </CardBody></Card>
      </div>
    </div>
  );
}
