import Link from "next/link";
import { ArrowRight, CalendarClock, FilePlus2, FileText, Search } from "lucide-react";
import { getAccount } from "@/lib/account";
import { supabaseServer } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, Input } from "@/components/ui/primitives";
import { iconFor } from "@/components/icons";
import { formatDate } from "@/lib/utils";
import { SubscriptionBadge } from "@/components/portal/subscription-badge";
import { getSiteSettings, priceLabel } from "@/lib/settings";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const [account, site] = await Promise.all([getAccount(), getSiteSettings()]);
  const supabase = await supabaseServer();
  const [{ count }, { data: recent }, { data: categories }, { data: popular }] = await Promise.all([
    supabase.from("generated_documents").select("id", { count: "exact", head: true }),
    supabase.from("generated_documents").select("id,title,language,created_at").order("created_at", { ascending: false }).limit(5),
    supabase.from("document_categories").select("slug,name_en,name_ur,icon").is("parent_id", null).order("sort_order"),
    supabase.from("legal_documents").select("slug,name_en,icon").eq("publication_status", "published").order("sort_order").limit(4),
  ]);
  const firstName = account.profile?.full_name?.split(" ")[0] ?? "there";

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-navy-900">Welcome, {firstName}</h1>
          <p className="mt-1 text-sm text-muted">Create, review and download your legal drafts.</p>
        </div>
        <form action="/create" className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input name="q" placeholder="Search documents…" className="pl-9" aria-label="Search documents" />
        </form>
      </header>

      <div className="grid gap-5 md:grid-cols-3">
        <Card><CardBody>
          <p className="text-sm text-muted">Subscription</p>
          <div className="mt-2"><SubscriptionBadge entitlement={account.entitlement} /></div>
          {!account.canGenerate && (
            <Button asChild size="sm" variant="gold" className="mt-4"><Link href="/subscription">{account.entitlement === "expired" ? "Renew" : "Subscribe"} — {priceLabel(site.plan)}/month</Link></Button>
          )}
        </CardBody></Card>
        <Card><CardBody>
          <p className="flex items-center gap-2 text-sm text-muted"><CalendarClock className="size-4" />{account.entitlement === "canceled_in_period" ? "Access ends" : "Renews / expires"}</p>
          <p className="mt-2 text-2xl font-semibold text-navy-900">
            {account.subscription?.current_period_end ? formatDate(account.subscription.current_period_end) : "—"}
          </p>
        </CardBody></Card>
        <Card><CardBody>
          <p className="flex items-center gap-2 text-sm text-muted"><FileText className="size-4" />Documents generated</p>
          <p className="mt-2 text-2xl font-semibold text-navy-900">{count ?? 0}</p>
        </CardBody></Card>
      </div>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-navy-900">Quick create</h2>
          <Link href="/create" className="text-sm text-navy-800 hover:underline">Browse all</Link>
        </div>
        {popular?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {popular.map((d) => {
              const Icon = iconFor(d.icon);
              return (
                <Link key={d.slug} href={`/create/${d.slug}`}>
                  <Card className="h-full hover:shadow-lg"><CardBody className="flex items-center gap-3 p-4">
                    <Icon className="size-5 text-gold-600" /><span className="text-sm font-medium">{d.name_en}</span>
                  </CardBody></Card>
                </Link>
              );
            })}
          </div>
        ) : (
          <Card><CardBody className="text-sm text-muted">
            Templates are being reviewed by our legal team. Published documents will appear here as soon as they are approved.
          </CardBody></Card>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="mb-4 font-semibold text-navy-900">Recent documents</h2>
          <Card>
            {recent?.length ? (
              <ul className="divide-y divide-line">
                {recent.map((r) => (
                  <li key={r.id}>
                    <Link href={`/my-documents/${r.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-navy-50/50">
                      <span className="truncate text-sm font-medium">{r.title}</span>
                      <span className="flex shrink-0 items-center gap-3 text-xs text-muted">
                        <Badge>{r.language === "ur" ? "اردو" : "English"}</Badge>{formatDate(r.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
                <FilePlus2 className="size-8 text-navy-100" />
                <p className="text-sm text-muted">You haven&apos;t created any documents yet.</p>
                <Button asChild size="sm"><Link href="/create">Create your first document <ArrowRight /></Link></Button>
              </CardBody>
            )}
          </Card>
        </section>
        <section>
          <h2 className="mb-4 font-semibold text-navy-900">Browse categories</h2>
          <Card><ul className="divide-y divide-line">
            {(categories ?? []).map((c) => {
              const Icon = iconFor(c.icon);
              return (
                <li key={c.slug}>
                  <Link href={`/create?category=${c.slug}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-navy-50/50">
                    <Icon className="size-4 text-gold-600" /><span className="flex-1">{c.name_en}</span>
                    <span lang="ur" className="text-xs text-muted">{c.name_ur}</span>
                  </Link>
                </li>
              );
            })}
          </ul></Card>
        </section>
      </div>
    </div>
  );
}
