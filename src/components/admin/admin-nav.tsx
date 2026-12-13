"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Banknote, BadgeCheck, Bot, Sparkles, FileText, FileUp, FolderPlus, LayoutDashboard, Megaphone, Scale, ScrollText, Settings, Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon; roles: string[]; exact?: boolean };
const ALL = ["super_admin", "content_admin", "legal_reviewer", "support"];
const CONTENT = ["super_admin", "content_admin"];

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard, roles: ALL, exact: true }] },
  { title: "Content", items: [
    { href: "/admin/catalogue", label: "Categories & documents", icon: FolderPlus, roles: CONTENT },
    { href: "/admin/templates/upload", label: "Upload a template", icon: FileUp, roles: CONTENT },
    { href: "/admin/templates/ai", label: "Generate with AI", icon: Sparkles, roles: CONTENT },
    { href: "/admin/templates", label: "Templates", icon: FileText, roles: [...CONTENT, "legal_reviewer"] },
    { href: "/admin/review", label: "Legal review", icon: Scale, roles: [...CONTENT, "legal_reviewer"] },
  ] },
  { title: "Customers", items: [
    { href: "/admin/users", label: "Users & access", icon: Users, roles: ["super_admin", "support"] },
    { href: "/admin/paid-reviews", label: "Paid reviews", icon: BadgeCheck, roles: ["super_admin", "legal_reviewer", "support"] },
    { href: "/admin/pricing", label: "Plans & payments", icon: Banknote, roles: ["super_admin", "support"] },
  ] },
  { title: "Website", items: [
    { href: "/admin/announcement", label: "Announcement bar", icon: Megaphone, roles: ["super_admin"] },
    { href: "/admin/ai", label: "AI connections", icon: Bot, roles: CONTENT },
    { href: "/admin/settings", label: "Settings", icon: Settings, roles: ["super_admin"] },
  ] },
  { title: "Reports", items: [
    { href: "/admin/analytics", label: "Analytics", icon: Activity, roles: CONTENT },
    { href: "/admin/audit", label: "Audit log", icon: ScrollText, roles: ["super_admin"] },
  ] },
];

/** Longest matching href wins, so /admin/templates/upload doesn't also light up Templates. */
function activeHref(path: string, items: Item[]) {
  return items.filter((i) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function AdminNav({ roles }: { roles: string[] }) {
  const path = usePathname();
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.some((r) => roles.includes(r))) })).filter((g) => g.items.length);
  const active = activeHref(path, groups.flatMap((g) => g.items));

  return (
    <nav aria-label="Admin" className="lg:sticky lg:top-6">
      <p className="mb-3 hidden px-3 text-xs font-semibold uppercase tracking-wider text-gold-600 lg:block">Admin panel</p>
      {/* Mobile: one scrolling row. Desktop: grouped list. */}
      <div className="-mx-1 flex gap-1 overflow-x-auto pb-2 lg:mx-0 lg:block lg:space-y-5 lg:overflow-visible lg:pb-0">
        {groups.map((g) => (
          <div key={g.title || "home"} className="contents lg:block">
            {g.title && <p className="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted lg:block">{g.title}</p>}
            <ul className="contents lg:block lg:space-y-0.5">
              {g.items.map((i) => {
                const on = i.href === active;
                return (
                  <li key={i.href} className="shrink-0">
                    <Link href={i.href} aria-current={on ? "page" : undefined}
                      className={cn("flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
                        on ? "bg-navy-900 font-medium text-white" : "text-ink hover:bg-navy-50")}>
                      <i.icon className={cn("size-4", on ? "text-gold-500" : "text-navy-700")} aria-hidden />{i.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
