import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Card, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Admin · Audit log" };
export const dynamic = "force-dynamic";
const PAGE = 100;

export default async function AuditLog({ searchParams }: { searchParams: Promise<{ action?: string; entity?: string; before?: string }> }) {
  await requireAdmin(["super_admin"]);
  const { action = "", entity = "", before } = await searchParams;
  let q = (await supabaseServer()).from("audit_logs").select("id,actor_id,action,entity_type,entity_id,metadata,created_at")
    .order("id", { ascending: false }).limit(PAGE);
  if (action) q = q.ilike("action", `${action.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  if (entity) q = q.eq("entity_type", entity);
  if (before && /^\d+$/.test(before)) q = q.lt("id", Number(before));
  const { data } = await q;
  const rows = data ?? [];

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2">
        <Input name="action" defaultValue={action} placeholder="Action starts with… (e.g. template_version)" className="max-w-xs" />
        <select name="entity" defaultValue={entity} className="h-11 rounded-lg border border-line bg-white px-3 text-sm">
          <option value="">All entities</option>{["template_version", "subscription", "user", "catalogue", "generated_document"].map((e) => <option key={e}>{e}</option>)}
        </select>
        <Button variant="outline">Filter</Button>
      </form>
      <Card className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-line text-left uppercase tracking-wide text-muted">
            <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">Entity</th><th className="px-3 py-2">Actor</th><th className="px-3 py-2">Details</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-3 py-2">{new Date(r.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}</td>
                <td className="px-3 py-2 font-mono">{r.action}</td>
                <td className="px-3 py-2">{r.entity_type}<div className="font-mono text-muted">{r.entity_id?.slice(0, 13)}</div></td>
                <td className="px-3 py-2 font-mono">{r.actor_id ? <Link className="underline" href={`/admin/users/${r.actor_id}`}>{r.actor_id.slice(0, 8)}</Link> : "system"}</td>
                <td className="max-w-md px-3 py-2"><code className="break-all text-muted">{JSON.stringify(r.metadata)}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {rows.length === PAGE && <Link className="text-sm underline" href={`?action=${encodeURIComponent(action)}&entity=${entity}&before=${rows[rows.length - 1].id}`}>Older →</Link>}
    </div>
  );
}
