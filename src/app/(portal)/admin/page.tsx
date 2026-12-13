import Link from "next/link";
import {
  AlertTriangle, ArrowUpRight, Banknote, FileUp, FolderPlus, Megaphone, Scale, Sparkles, UserPlus, type LucideIcon,
} from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Card, CardBody } from "@/components/ui/primitives";
import { formatPkr } from "@/lib/utils";
import { isAnnouncementLive, normalizeAnnouncement } from "@/lib/settings";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

type Overview = {
  users: number; new_users_7d: number; active_paid: number; active_complimentary: number; past_due: number;
  revenue_month_minor: number; failed_month: number; documents_total: number; documents_7d: number;
  templates_in_review: number; templates_draft: number; documents_published: number; documents_coming_soon: number;
  categories: number; webhook_problems_7d: number; price_minor: number; announcement: unknown;
};

const ACTIONS: { href: string; title: string; text: string; icon: LucideIcon; roles: string[] }[] = [
  { href: "/admin/catalogue#new-category", title: "Add a category", text: "Group documents, e.g. “Banking”", icon: FolderPlus, roles: ["super_admin", "content_admin"] },
  { href: "/admin/templates/upload", title: "Upload a template", text: "Turn a Word file into a guided form", icon: FileUp, roles: ["super_admin", "content_admin"] },
  { href: "/admin/templates/ai", title: "Generate a template with AI", text: "Describe a document; AI drafts it", icon: Sparkles, roles: ["super_admin", "content_admin"] },
  { href: "/admin/announcement", title: "Announcement bar", text: "Show a message across the site", icon: Megaphone, roles: ["super_admin"] },
  { href: "/admin/pricing", title: "Plans & prices", text: "Full plan and category plans", icon: Banknote, roles: ["super_admin"] },
  { href: "/admin/users", title: "Give someone access", text: "Free access for testers or partners", icon: UserPlus, roles: ["super_admin"] },
  { href: "/admin/review", title: "Review templates", text: "Approve drafts waiting for review", icon: Scale, roles: ["super_admin", "content_admin", "legal_reviewer"] },
];

export default async function AdminDashboard() {
  const account = await requireAdmin();
  const { data, error } = await (await supabaseServer()).rpc("admin_overview");
  const o = data as Overview | null;
  const name = (account.profile?.full_name ?? "").split(" ")[0] || "there";
  const actions = ACTIONS.filter((a) => a.roles.some((r) => account.roles.includes(r)));

  const attention: { text: string; href: string; tone: "warning" | "error" }[] = [];
  if (o) {
    if (o.templates_in_review) attention.push({ text: `${o.templates_in_review} template${o.templates_in_review > 1 ? "s are" : " is"} waiting for legal review`, href: "/admin/review", tone: "warning" });
    if (o.webhook_problems_7d) attention.push({ text: `${o.webhook_problems_7d} payment notification${o.webhook_problems_7d > 1 ? "s" : ""} could not be matched this week`, href: "/admin/pricing#problems", tone: "error" });
    if (o.past_due) attention.push({ text: `${o.past_due} subscriber${o.past_due > 1 ? "s have" : " has"} a failed renewal payment`, href: "/admin/pricing#payments", tone: "warning" });
    if (o.documents_coming_soon) attention.push({ text: `${o.documents_coming_soon} document${o.documents_coming_soon > 1 ? "s show" : " shows"} “Coming soon” (no published template yet)`, href: "/admin/templates", tone: "warning" });
  }
  const live = o ? isAnnouncementLive(normalizeAnnouncement(o.announcement)) : false;

  const stats: { label: string; value: string | number; sub?: string; href?: string }[] = o ? [
    { label: "Users", value: o.users, sub: `+${o.new_users_7d} this week`, href: "/admin/users" },
    { label: "Paying subscribers", value: o.active_paid, sub: `${o.active_complimentary} with free access`, href: "/admin/users" },
    { label: "Payments this month", value: formatPkr(o.revenue_month_minor), sub: `${o.failed_month} failed`, href: "/admin/pricing#payments" },
    { label: "Monthly price", value: formatPkr(o.price_minor), sub: "Change in Pricing", href: "/admin/pricing" },
    { label: "Documents generated", value: o.documents_total, sub: `${o.documents_7d} this week`, href: "/admin/analytics" },
    { label: "Live documents", value: o.documents_published, sub: `${o.categories} categories`, href: "/admin/catalogue" },
    { label: "Draft templates", value: o.templates_draft, sub: `${o.templates_in_review} in review`, href: "/admin/templates" },
    { label: "Announcement bar", value: live ? "On" : "Off", sub: live ? "Showing on the site" : "Nothing showing", href: "/admin/announcement" },
  ] : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Welcome back, {name}</h1>
        <p className="mt-1 text-sm text-muted">Everything you need to run the site, in one place.</p>
      </div>

      {error && <Alert tone="error">{/admin_overview/.test(error.message)
        ? "The database is missing migration 0007_admin_console.sql. Run it in the Supabase SQL editor, then reload."
        : `Could not load the dashboard: ${error.message}`}</Alert>}

      {attention.length > 0 && (
        <section aria-labelledby="attention">
          <h2 id="attention" className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Needs your attention</h2>
          <ul className="space-y-2">
            {attention.map((a) => (
              <li key={a.text}>
                <Link href={a.href} className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm hover:shadow-sm ${a.tone === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
                  <span className="flex items-center gap-2"><AlertTriangle className="size-4 shrink-0" />{a.text}</span>
                  <ArrowUpRight className="size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="quick">
        <h2 id="quick" className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {actions.map((a) => (
            <Link key={a.href} href={a.href} className="group flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-card)] transition hover:border-gold-500">
              <span className="rounded-lg bg-navy-50 p-2.5 text-navy-800 group-hover:bg-navy-900 group-hover:text-gold-500"><a.icon className="size-5" /></span>
              <span><span className="block font-medium text-navy-900">{a.title}</span><span className="text-sm text-muted">{a.text}</span></span>
            </Link>
          ))}
        </div>
      </section>

      {o && (
        <section aria-labelledby="numbers">
          <h2 id="numbers" className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">At a glance</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((s) => (
              <Link key={s.label} href={s.href ?? "#"} className="block">
                <Card className="h-full transition hover:border-gold-500"><CardBody>
                  <p className="text-sm text-muted">{s.label}</p>
                  <p className="mt-1 text-2xl font-semibold text-navy-900">{s.value}</p>
                  {s.sub && <p className="mt-1 text-xs text-muted">{s.sub}</p>}
                </CardBody></Card>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
