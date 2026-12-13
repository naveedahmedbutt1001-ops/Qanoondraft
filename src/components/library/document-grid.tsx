import Link from "next/link";
import { Clock, Languages, Lock } from "lucide-react";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { iconFor } from "@/components/icons";

export type LibraryDoc = {
  slug: string; name_en: string; name_ur: string; description_en: string | null; icon: string;
  publication_status: "coming_soon" | "awaiting_review" | "published" | "unpublished";
  variants: number; category_slug: string; category_id: string;
};

const STATUS = {
  coming_soon: { label: "Coming soon", tone: "neutral" as const },
  awaiting_review: { label: "Awaiting legal review", tone: "warning" as const },
  published: { label: "Available", tone: "success" as const },
  unpublished: { label: "Unavailable", tone: "neutral" as const },
};

/** Document cards; only published documents get a Create button. */
export function DocumentGrid({ docs, createHref, isLocked }: {
  docs: LibraryDoc[]; createHref: (d: LibraryDoc) => string;
  /** Signed-in user without a plan for this document's category: show "Unlock" instead of "Create". */
  isLocked?: (d: LibraryDoc) => boolean;
}) {
  if (!docs.length) return <p className="py-10 text-center text-sm text-muted">No documents match your search.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {docs.map((d) => {
        const Icon = iconFor(d.icon);
        const s = STATUS[d.publication_status];
        const live = d.publication_status === "published";
        return (
          <Card key={d.slug} className="flex flex-col"><CardBody className="flex flex-1 flex-col">
            <div className="flex items-start justify-between gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-900"><Icon className="size-5" /></span>
              <Badge tone={s.tone}>{!live && <Clock className="size-3" />}{s.label}</Badge>
            </div>
            <h3 className="mt-4 font-semibold text-navy-900">{d.name_en}</h3>
            <p lang="ur" dir="rtl" className="text-sm text-muted">{d.name_ur}</p>
            {d.description_en && <p className="mt-2 text-sm text-muted">{d.description_en}</p>}
            <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-muted">
              <span className="flex items-center gap-1"><Languages className="size-3.5" />English · اردو</span>
              {d.variants > 1 && <span>{d.variants} variations</span>}
            </div>
            {live && (isLocked?.(d)
              ? <Button asChild size="sm" variant="outline" className="mt-4"><Link href={createHref(d)}><Lock />Unlock with a plan</Link></Button>
              : <Button asChild size="sm" className="mt-4"><Link href={createHref(d)}>Create Document</Link></Button>)}
          </CardBody></Card>
        );
      })}
    </div>
  );
}
