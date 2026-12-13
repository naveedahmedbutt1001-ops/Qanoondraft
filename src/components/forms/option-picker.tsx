"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { Jurisdiction, Lang } from "@/lib/engine";

type Option = {
  version_id: string; variant_slug: string; variant_en: string; variant_ur: string;
  variant_description: string | null; jurisdiction: Jurisdiction; languages: Lang[];
};

const J: Record<Jurisdiction, string> = {
  federal: "All Pakistan", punjab: "Punjab", sindh: "Sindh", kpk: "Khyber Pakhtunkhwa",
  balochistan: "Balochistan", ict: "Islamabad Capital Territory", ajk: "Azad Jammu and Kashmir", gb: "Gilgit-Baltistan",
};

/** Step 0: choose the variation (e.g. Special / General) and the province it is drafted for. */
export function OptionPicker({ slug, options }: { slug: string; options: Option[] }) {
  const router = useRouter();
  const variants = useMemo(() => {
    const m = new Map<string, Option[]>();
    options.forEach((o) => m.set(o.variant_slug, [...(m.get(o.variant_slug) ?? []), o]));
    return [...m.entries()];
  }, [options]);
  const [variant, setVariant] = useState(variants.length === 1 ? variants[0][0] : "");
  const jurisdictions = variants.find(([v]) => v === variant)?.[1] ?? [];
  const [versionId, setVersionId] = useState("");
  const chosen = jurisdictions.find((j) => j.version_id === versionId) ?? (jurisdictions.length === 1 ? jurisdictions[0] : undefined);

  return (
    <div className="space-y-8">
      {variants.length > 1 && (
        <fieldset>
          <legend className="mb-3 font-semibold text-navy-900">1. Select the type</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {variants.map(([slugV, opts]) => {
              const o = opts[0];
              const active = variant === slugV;
              return (
                <button key={slugV} type="button" onClick={() => { setVariant(slugV); setVersionId(""); }} aria-pressed={active} className="text-left">
                  <Card className={cn("h-full transition", active ? "border-navy-900 ring-2 ring-navy-100" : "hover:border-navy-700")}>
                    <CardBody className="p-5">
                      <div className="flex items-start justify-between">
                        <div><p className="font-semibold">{o.variant_en}</p><p lang="ur" className="text-sm text-muted">{o.variant_ur}</p></div>
                        {active && <Check className="size-5 text-navy-900" />}
                      </div>
                      {o.variant_description && <p className="mt-2 text-sm text-muted">{o.variant_description}</p>}
                    </CardBody>
                  </Card>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {variant && (
        <fieldset>
          <legend className="mb-3 font-semibold text-navy-900">{variants.length > 1 ? "2. " : ""}Where will this document be used?</legend>
          <p className="mb-3 text-sm text-muted">Only provinces with a legally reviewed template are listed.</p>
          <div className="flex flex-wrap gap-2">
            {jurisdictions.map((j) => {
              const active = chosen?.version_id === j.version_id;
              return (
                <button key={j.version_id} type="button" onClick={() => setVersionId(j.version_id)} aria-pressed={active}
                  className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm",
                    active ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white hover:border-navy-700")}>
                  <MapPin className="size-4" />{J[j.jurisdiction]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <Button size="lg" disabled={!chosen} onClick={() => chosen && router.push(`/create/${slug}/form?v=${chosen.version_id}`)}>
        Continue to form <ArrowRight />
      </Button>
    </div>
  );
}
