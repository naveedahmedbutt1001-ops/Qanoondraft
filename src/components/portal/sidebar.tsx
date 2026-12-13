"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bell, CreditCard, FileClock, FileText, Gauge, HelpCircle, LayoutGrid, LogOut, Menu, Receipt, Settings, Shield, X,
} from "lucide-react";
import { Logo } from "@/components/site/site-chrome";
import { logoutAction } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/create", label: "All Documents", icon: LayoutGrid },
  { href: "/my-documents", label: "My Documents", icon: FileText },
  { href: "/drafts", label: "Saved Drafts", icon: FileClock },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/subscription", label: "Subscription", icon: CreditCard },
  { href: "/payments", label: "Payment History", icon: Receipt },
  { href: "/profile", label: "Settings", icon: Settings },
  { href: "/help", label: "Help Centre", icon: HelpCircle },
];

export function Sidebar({ name, isAdmin, unread = 0 }: { name: string; isAdmin: boolean; unread?: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav aria-label="Portal" className="flex flex-1 flex-col gap-1 px-3">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-white/10 text-white" : "text-navy-100/75 hover:bg-white/5 hover:text-white")}>
            <Icon className={cn("size-4", active && "text-gold-300")} />{label}
            {href === "/notifications" && unread > 0 && (
              <span className="ms-auto rounded-full bg-gold-500 px-2 text-xs font-semibold text-navy-950" aria-label={`${unread} unread`}>{unread}</span>
            )}
          </Link>
        );
      })}
      {isAdmin && (
        <Link href="/admin" className="mt-4 flex items-center gap-3 rounded-lg border border-gold-300/40 px-3 py-2 text-sm text-gold-300 hover:bg-white/5">
          <Shield className="size-4" />Admin portal
        </Link>
      )}
    </nav>
  );
  const footer = (
    <div className="border-t border-white/10 p-4">
      <p className="truncate text-sm text-white">{name}</p>
      <form action={logoutAction}><button className="mt-2 flex items-center gap-2 text-xs text-navy-100/70 hover:text-white"><LogOut className="size-3.5" />Log out</button></form>
    </div>
  );

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between bg-navy-900 px-4 lg:hidden">
        <Logo light />
        <button onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} className="text-white">{open ? <X /> : <Menu />}</button>
      </div>
      <div className="h-14 lg:hidden" />
      <aside className={cn(
        "fixed inset-y-0 left-0 z-30 flex w-64 flex-col gap-6 bg-navy-900 pt-20 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:pt-6",
        open ? "translate-x-0" : "-translate-x-full",
      )}>
        <div className="hidden px-6 lg:block"><Logo light /></div>
        {nav}
        {footer}
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
