import { supabaseServer } from "@/lib/supabase/server";
import { listLibrary } from "@/lib/catalog/queries";
import { LibraryView } from "@/components/library/library-view";

export const metadata = { title: "Document library" };

export default async function PublicLibraryPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const sp = await searchParams;
  const { categories, docs, activeCategory } = await listLibrary(await supabaseServer(), sp);
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <h1 className="font-serif text-4xl text-navy-900">Document library</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Documents marked &ldquo;Coming soon&rdquo; or &ldquo;Awaiting legal review&rdquo; become available once a qualified Pakistani legal professional has approved their template.
      </p>
      <div className="mt-10">
        <LibraryView base="/documents" categories={categories} docs={docs} active={activeCategory} q={sp.q}
          createHref={(d) => `/register?next=/create/${d.slug}`} />
      </div>
    </div>
  );
}
