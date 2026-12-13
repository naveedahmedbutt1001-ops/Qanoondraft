import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Badge, Card, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { GrantAccessInline } from "@/components/admin/user-actions";

export const metadata = { title: "Admin · Users" };
export const dynamic = "force-dynamic";
const PAGE = 50;

type Row = { id: string; email: string; full_name: string; status: string; created_at: string; sub_status: string | null; sub_provider: string | null; period_end: string | null; documents: number };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const account = await requireAdmin(["super_admin", "support"]);
  const isSuper = account.roles.includes("super_admin");
  const { q = "", page = "0" } = await searchParams;
  const p = Math.max(0, Number(page) || 0);
  const { data, error } = await (await supabaseServer()).rpc("admin_list_users", { p_query: q.slice(0, 80), p_limit: PAGE + 1, p_offset: p * PAGE });
  const rows = ((data ?? []) as Row[]);
  const live = (r: Row) => r.period_end && new Date(r.period_end) > new Date() && r.sub_status !== "pending";

  return (
    <div className="space-y-4">
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} placeholder="Search name or email" className="max-w-sm" aria-label="Search users" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">User</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Access</th><th className="px-4 py-3">Docs</th><th className="px-4 py-3">Joined</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id} className="hover:bg-navy-50/50">
                <td className="px-4 py-3"><Link href={`/admin/users/${r.id}`} className="font-medium text-navy-900 hover:underline">{r.full_name}</Link><div className="text-xs text-muted">{r.email}</div></td>
                <td className="px-4 py-3"><Badge tone={r.status === "active" ? "success" : "danger"}>{r.status}</Badge></td>
                <td className="px-4 py-3">
                  {live(r) ? <Badge tone={r.sub_provider === "complimentary" ? "gold" : "success"}>{r.sub_provider === "complimentary" ? "Complimentary" : r.sub_status} · to {formatDate(r.period_end!)}</Badge>
                    : <Badge>{r.sub_status ?? "none"}</Badge>}
                  {isSuper && (r.sub_provider === "complimentary" || !live(r)) && (
                    <div className="mt-2"><GrantAccessInline userId={r.id} label={live(r) ? "Extend access" : "Grant access"} /></div>
                  )}
                </td>
                <td className="px-4 py-3">{r.documents}</td>
                <td className="px-4 py-3 text-muted">{formatDate(r.created_at)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted">No users found.</td></tr>}
          </tbody>
        </table>
      </Card>
      <div className="flex justify-between text-sm">
        {p > 0 ? <Link href={`?q=${encodeURIComponent(q)}&page=${p - 1}`} className="underline">← Previous</Link> : <span />}
        {rows.length > PAGE && <Link href={`?q=${encodeURIComponent(q)}&page=${p + 1}`} className="underline">Next →</Link>}
      </div>
    </div>
  );
}
