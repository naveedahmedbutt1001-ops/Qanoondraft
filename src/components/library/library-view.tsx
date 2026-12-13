import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/primitives";
import { DocumentGrid, type LibraryDoc } from "./document-grid";
import { cn } from "@/lib/utils";

type Cat = { slug: string; name_en: string };

/** Shared by the public library (/documents) and the portal (/create). */
export function LibraryView({ base, categories, docs, active, q, createHref, isLocked }: {
  base: string; categories: Cat[]; docs: LibraryDoc[]; active?: string; q?: string; createHref: (d: LibraryDoc) => string;
  isLocked?: (d: LibraryDoc) => boolean;
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Categories" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
        <CatLink href={base} active={!active} label="All categories" />
        {categories.map((c) => <CatLink key={c.slug} href={`${base}?category=${c.slug}`} active={active === c.slug} label={c.name_en} />)}
      </nav>
      <div>
        <form className="relative mb-6 max-w-md">
          {active && <input type="hidden" name="category" value={active} />}
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input name="q" defaultValue={q} placeholder="Search documents" className="pl-9" aria-label="Search documents" />
        </form>
        <DocumentGrid docs={docs} createHref={createHref} isLocked={isLocked} />
      </div>
    </div>
  );
}

function CatLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={cn("whitespace-nowrap rounded-lg px-3 py-2 text-sm", active ? "bg-navy-900 text-white" : "text-muted hover:bg-navy-50 hover:text-navy-900")}>
      {label}
    </Link>
  );
}
