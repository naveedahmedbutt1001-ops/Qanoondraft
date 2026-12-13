"use client";
import { useActionState, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { aiDraftAction, type AiDraftState } from "@/app/(portal)/create/ai/actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const TIPS = [
  "Who the parties are: full names, father's/husband's names, CNIC numbers, addresses",
  "What is being agreed or declared, and for what purpose",
  "Amounts, dates, durations, payment terms",
  "Property, vehicle or account details if relevant",
  "Anything special you want included or excluded",
];

export function AiDraftForm({ categories, preselect, remaining }: { categories: { id: string; name_en: string }[]; preselect?: string; remaining: number }) {
  const [state, action, pending] = useActionState<AiDraftState, FormData>(aiDraftAction, {});
  const [lang, setLang] = useState<"en" | "ur">("en");
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor="category">Category</Label>
          <select id="category" name="category" required defaultValue={preselect ?? (categories.length === 1 ? categories[0].id : "")} className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">
            <option value="" disabled>Choose…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
          </select></div>
        <fieldset><legend className="mb-1.5 text-sm font-medium text-ink">Language of the document</legend>
          <div className="grid grid-cols-2 gap-2">
            {([["en", "English"], ["ur", "اردو"]] as const).map(([v, l]) => (
              <label key={v} className={cn("cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm", lang === v ? "border-navy-900 ring-1 ring-navy-900" : "border-line", v === "ur" && "font-urdu")}>
                <input type="radio" name="language" value={v} checked={lang === v} onChange={() => setLang(v)} className="sr-only" />{l}
              </label>
            ))}
          </div></fieldset>
      </div>
      <div><Label htmlFor="title">What document do you need?</Label>
        <Input id="title" name="title" required maxLength={120} placeholder="e.g. Agreement to sell a motorcycle" /></div>
      <div>
        <Label htmlFor="description">Describe it in your own words</Label>
        <textarea id="description" name="description" required minLength={40} maxLength={6000} rows={9} dir="auto"
          className="w-full rounded-lg border border-line p-3 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
          placeholder="e.g. I, Ahmed Raza s/o Raza Khan (CNIC 35202-1234567-1) of Model Town Lahore, am selling my Honda CD-70 (2021, reg. LEB-21-1234) to Bilal Akram s/o Muhammad Akram of Johar Town Lahore for Rs. 150,000. He pays Rs. 50,000 today and the rest by 31 January. Possession today; transfer within 30 days at the buyer's cost…" />
        <ul className="mt-2 grid gap-1 text-xs text-muted sm:grid-cols-2">{TIPS.map((t) => <li key={t}>• {t}</li>)}</ul>
      </div>
      <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-navy-900" />
        <span>I understand this draft is written by an AI tool from my description, has <b>not</b> been checked by a lawyer, and may contain mistakes. My description is sent to the AI service to write it.</span>
      </label>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" variant="gold" disabled={pending || remaining <= 0}>
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}{pending ? "Drafting your document…" : "Draft my document"}
        </Button>
        <p className="text-sm text-muted">{pending ? "This usually takes 20–60 seconds." : `${remaining} AI draft${remaining === 1 ? "" : "s"} left this month.`}</p>
      </div>
    </form>
  );
}
