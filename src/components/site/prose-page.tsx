export function ProsePage({ title, updated, children, draftNotice }: {
  title: string; updated?: string; children: React.ReactNode; draftNotice?: boolean;
}) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-semibold text-navy-900">{title}</h1>
      {updated && <p className="mt-2 text-sm text-muted">Last updated {updated}</p>}
      {draftNotice && (
        <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Working draft — to be finalised by the company&apos;s legal counsel before launch.
        </p>
      )}
      <div className="mt-8 space-y-5 text-[15px] leading-7 text-ink [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-navy-900 [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
    </article>
  );
}
