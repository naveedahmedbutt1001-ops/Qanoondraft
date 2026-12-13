import Link from "next/link";
import { Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INITIAL_CATALOGUE } from "@/lib/catalog/initial-catalogue";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2 font-semibold tracking-tight ${light ? "text-white" : "text-navy-900"}`}>
      <span className="grid size-8 place-items-center rounded-lg bg-gold-500 text-navy-950"><Scale className="size-4" /></span>
      QanoonDraft
    </Link>
  );
}

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/documents", label: "Documents" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQs" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden gap-7 text-sm text-muted md:flex">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-navy-900">{n.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
          <Button asChild size="sm"><Link href="/register">Get started</Link></Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-navy-950 text-navy-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-1">
          <Logo light />
          <p className="mt-4 text-sm text-navy-100/70">Drafting assistance for Pakistani legal documents in English and Urdu. Not a law firm and not a substitute for legal advice.</p>
        </div>
        <FooterCol title="Company" links={[["About", "/about"], ["How it works", "/#how-it-works"], ["Pricing", "/#pricing"], ["FAQs", "/#faq"], ["Contact", "/contact"]]} />
        <FooterCol title="Legal" links={[["Terms and Conditions", "/terms"], ["Privacy Policy", "/privacy"], ["Legal Disclaimer", "/disclaimer"]]} />
        <FooterCol title="Documents" links={INITIAL_CATALOGUE.map((c) => [c.en, `/documents?category=${c.slug}`] as [string, string])} />
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-navy-100/60">© {new Date().getFullYear()} QanoonDraft</div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map(([l, h]) => <li key={h}><Link href={h} className="text-navy-100/70 hover:text-gold-500">{l}</Link></li>)}
      </ul>
    </div>
  );
}
