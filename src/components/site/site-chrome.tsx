import Link from "next/link";
import { Button } from "@/components/ui/button";
import { INITIAL_CATALOGUE } from "@/lib/catalog/initial-catalogue";

/**
 * Brand mark: a document with a folded corner on the green tile, carrying a small
 * violet seal (the stamp-ink accent) where an attestation stamp would sit.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-navy-900" />
      <path d="M10 7.5h8.5l4.5 4.5v12.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z" fill="#fff" />
      <path d="M18.5 7.5V12h4.5" fill="none" stroke="#0d3a2f" strokeOpacity=".25" strokeWidth="1.2" />
      <path d="M12 14.5h7M12 17.5h7M12 20.5h4" stroke="#0d3a2f" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="21.5" cy="22" r="4.2" className="fill-gold-500" stroke="#fff" strokeWidth="1.4" />
      <path d="m19.7 22 1.2 1.2 2.3-2.4" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ light = false, urdu = false }: { light?: boolean; urdu?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 ${light ? "text-white" : "text-navy-900"}`} aria-label="QanoonDraft home">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-bold tracking-tight">QanoonDraft</span>
        {urdu && <span lang="ur" dir="rtl" className={`mt-1 text-[11px] leading-[1.9] ${light ? "text-navy-100/80" : "text-muted"}`}>قانون ڈرافٹ</span>}
      </span>
    </Link>
  );
}

const NAV = [
  { href: "/documents", label: "Documents" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#lawyer-review", label: "Lawyer review" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQs" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden gap-7 text-[15px] text-muted lg:flex">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-navy-900">{n.label}</Link>)}
        </nav>
        <div className="flex items-center gap-1.5">
          <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
          <Button asChild size="sm"><Link href="/register"><span className="sm:hidden">Start</span><span className="hidden sm:inline">Start a document</span></Link></Button>
          {/* Phones: the page links in a small menu (no script needed). */}
          <details className="relative lg:hidden">
            <summary aria-label="Menu" className="grid size-9 cursor-pointer list-none place-items-center rounded-lg text-navy-900 hover:bg-navy-50">
              <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </summary>
            <nav aria-label="Main" className="absolute right-0 top-11 w-52 rounded-xl border border-line bg-white p-2 shadow-lg">
              {NAV.map((n) => <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-2 text-[15px] text-ink hover:bg-navy-50">{n.label}</Link>)}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-navy-950 text-navy-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo light urdu />
          <p className="mt-5 max-w-xs text-sm leading-6 text-navy-100/75">Legal documents for Pakistan in English and Urdu, ready for stamp paper. Drafting help, not legal advice: for that, use our lawyer review.</p>
        </div>
        <FooterCol title="QanoonDraft" links={[["About", "/about"], ["How it works", "/#how-it-works"], ["Lawyer review", "/#lawyer-review"], ["Pricing", "/#pricing"], ["Contact", "/contact"]]} />
        <FooterCol title="Legal" links={[["Terms and conditions", "/terms"], ["Privacy policy", "/privacy"], ["Legal disclaimer", "/disclaimer"]]} />
        <FooterCol title="Documents" links={INITIAL_CATALOGUE.map((c) => [c.en, `/documents?category=${c.slug}`] as [string, string])} />
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-navy-100/60 sm:px-6">
          <span>© {new Date().getFullYear()} QanoonDraft. Prices in Pakistani rupees.</span>
          <span lang="ur" dir="rtl" className="text-sm leading-loose">قانونی دستاویزات، آسان اور درست</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map(([l, h]) => <li key={h}><Link href={h} className="text-navy-100/70 hover:text-white">{l}</Link></li>)}
      </ul>
    </div>
  );
}
