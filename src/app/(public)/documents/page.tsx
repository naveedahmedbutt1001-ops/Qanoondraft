import { supabaseServer } from "@/lib/supabase/server";
import { listLibrary } from "@/lib/catalog/queries";
import { LibraryView } from "@/components/library/library-view";

export const metadata = { title: "Document library" };

export default async function PublicLibraryPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const sp = await searchParams;
  const { categories, docs, activeCategory } = await listLibrary(await supabaseServer(), sp);
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <h1 className="text-4xl font-semibold text-navy-900">Document library</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Every document comes in English and Urdu and is laid out for stamp paper. Pick one to see the questions it asks.
      </p>
      <div className="mt-10">
        <LibraryView base="/documents" categories={categories} docs={docs} active={activeCategory} q={sp.q}
          createHref={(d) => `/register?next=/create/${d.slug}`} />
      </div>
    </div>
  );
}
