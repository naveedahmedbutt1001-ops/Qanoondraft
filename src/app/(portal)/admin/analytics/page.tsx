import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/primitives";

export const metadata = { title: "Admin · Analytics" };
export const dynamic = "force-dynamic";

type Stats = {
  topDocuments: { name: string; n: number }[]; topCategories: { name: string; n: number }[];
  byLanguage: Record<string, number>; daily: { day: string; n: number }[]; signups: number;
};

export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin(["super_admin", "content_admin"]);
  const days = [7, 30, 90, 365].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const { data, error } = await (await supabaseServer()).rpc("admin_usage_stats", { p_days: days });
  const s = (data ?? { topDocuments: [], topCategories: [], byLanguage: {}, daily: [], signups: 0 }) as Stats;
  const total = s.daily.reduce((a, d) => a + d.n, 0);
  const max = Math.max(1, ...s.daily.map((d) => d.n));

  return (
    <div className="space-y-6">
      <div className="flex gap-2 text-sm">{[7, 30, 90, 365].map((d) => (
        <a key={d} href={`?days=${d}`} className={`rounded-full border px-3 py-1 ${d === days ? "border-navy-900 bg-navy-900 text-white" : "border-line"}`}>{d} days</a>
      ))}</div>
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <div className="grid gap-4 sm:grid-cols-4">
        {[["Documents generated", total], ["New sign-ups", s.signups], ["English", s.byLanguage.en ?? 0], ["Urdu", s.byLanguage.ur ?? 0]].map(([l, v]) => (
          <Card key={l as string}><CardBody><p className="text-sm text-muted">{l}</p><p className="mt-1 text-2xl font-semibold text-navy-900">{v}</p></CardBody></Card>
        ))}
      </div>
      <Card><CardBody>
        <h2 className="mb-4 font-semibold text-navy-900">Documents per day</h2>
        {s.daily.length ? (
          <div className="flex h-40 items-end gap-1" role="img" aria-label={`Documents per day over ${days} days, total ${total}`}>
            {s.daily.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 rounded-t bg-navy-700" style={{ height: `${(d.n / max) * 100}%`, minHeight: 2 }} />)}
          </div>
        ) : <p className="text-sm text-muted">No documents in this period.</p>}
      </CardBody></Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Ranked title="Most popular documents" rows={s.topDocuments} />
        <Ranked title="Most popular categories" rows={s.topCategories} />
      </div>
    </div>
  );
}

function Ranked({ title, rows }: { title: string; rows: { name: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Card><CardBody>
      <h2 className="mb-4 font-semibold text-navy-900">{title}</h2>
      {rows.length ? <ul className="space-y-2 text-sm">{rows.map((r) => (
        <li key={r.name}><div className="flex justify-between"><span>{r.name}</span><span className="text-muted">{r.n}</span></div>
          <div className="mt-1 h-1.5 rounded bg-navy-50"><div className="h-full rounded bg-gold-500" style={{ width: `${(r.n / max) * 100}%` }} /></div></li>
      ))}</ul> : <p className="text-sm text-muted">No data yet.</p>}
    </CardBody></Card>
  );
}
