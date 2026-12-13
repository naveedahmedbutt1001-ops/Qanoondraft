"use client";
import { useActionState, useState } from "react";
import { Layers, MousePointerClick, Pencil, Plus, Sparkles, Users } from "lucide-react";
import { savePlanAction, type FormState } from "@/app/(portal)/admin/console-actions";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import { cn, formatPkr } from "@/lib/utils";

export type AdminPlan = {
  id: string; code: string; name: string; description: string | null; price_minor: number; scope: "all" | "categories" | "choose"; choose_count: number;
  features: string[]; is_active: boolean; sort_order: number; ai_drafts_per_month: number;
  provider_plan_ids: Record<string, string>; categories: string[]; subscribers: number;
};
type Cat = { id: string; name_en: string; parent_id: string | null };
type Provider = { id: string; label: string } | null;

/** All plans, with "New plan" and inline editing. */
export function PlansManager({ plans, categories, provider, canEdit }: { plans: AdminPlan[]; categories: Cat[]; provider: Provider; canEdit: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const catName = new Map(categories.map((c) => [c.id, c.name_en]));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-navy-900">Plans</h2>
        {canEdit && editing !== "new" && <Button size="sm" onClick={() => setEditing("new")}><Plus />New plan</Button>}
      </div>
      <p className="text-sm text-muted">The main plan covers every document. Add cheaper plans that unlock a fixed set of categories (e.g. “Property — PKR 300”), or a “pick a category” plan where the customer chooses the category at checkout. People can hold several plans at once.</p>
      {editing === "new" && (
        <Card className="border-gold-500"><CardBody>
          <h3 className="mb-4 font-semibold text-navy-900">New plan</h3>
          <PlanForm categories={categories} provider={provider} onDone={() => setEditing(null)} />
        </CardBody></Card>
      )}
      {plans.map((p) => (
        <Card key={p.id} className={cn(!p.is_active && "opacity-70")}><CardBody>
          {editing === p.id ? (
            <PlanForm plan={p} categories={categories} provider={provider} onDone={() => setEditing(null)} />
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                  {p.name}
                  {p.code === "monthly" && <Badge tone="gold">Main plan</Badge>}
                  {!p.is_active && <Badge>Not offered</Badge>}
                </p>
                <p className="mt-0.5 text-2xl font-semibold text-navy-900">{formatPkr(p.price_minor)}<span className="text-sm font-normal text-muted"> / month</span></p>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
                  <Layers className="mt-0.5 size-4 shrink-0" />
                  {p.scope === "all" ? "All documents"
                    : p.scope === "choose" ? <>Customer picks {p.choose_count === 1 ? "any 1 category" : `any ${p.choose_count} categories`} from {p.categories.length ? p.categories.map((c) => catName.get(c) ?? "?").join(", ") : "all main categories"}</>
                    : p.categories.map((c) => catName.get(c) ?? "?").join(", ")}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
                  <span className="flex items-center gap-1"><Users className="size-3.5" />{p.subscribers} active</span>
                  <span className="flex items-center gap-1"><Sparkles className="size-3.5" />{p.ai_drafts_per_month} AI drafts / month</span>
                  {provider && <span>{provider.label} plan: {p.provider_plan_ids[provider.id] ?? <b className="text-amber-700">not set</b>}</span>}
                </p>
              </div>
              {canEdit && <Button size="sm" variant="outline" onClick={() => setEditing(p.id)}><Pencil />Edit</Button>}
            </div>
          )}
        </CardBody></Card>
      ))}
    </div>
  );
}

function PlanForm({ plan, categories, provider, onDone }: { plan?: AdminPlan; categories: Cat[]; provider: Provider; onDone: () => void }) {
  const [state, action, saving] = useActionState<FormState, FormData>(async (s, f) => {
    const r = await savePlanAction(s, f);
    if (r.ok && !plan) onDone();
    return r;
  }, {});
  const [scope, setScope] = useState<"all" | "categories" | "choose">(plan?.scope ?? "categories");
  // People's picks only make sense for the plan type they bought.
  const [pickCount, setPickCount] = useState(String(plan?.choose_count ?? 1));
  const typeLocked = !!plan && plan.subscribers > 0 && (plan.scope === "choose");
  const main = plan?.code === "monthly";
  const top = categories.filter((c) => !c.parent_id);
  const kids = (id: string) => categories.filter((c) => c.parent_id === id);

  return (
    <form action={action} className="space-y-4">
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div><Label htmlFor={`n-${plan?.id ?? "new"}`}>Plan name</Label><Input id={`n-${plan?.id ?? "new"}`} name="name" defaultValue={plan?.name} required maxLength={60} placeholder="e.g. Property documents" /></div>
        <div>
          <Label htmlFor={`p-${plan?.id ?? "new"}`}>Price (PKR / month)</Label>
          <Input id={`p-${plan?.id ?? "new"}`} name="price" inputMode="numeric" defaultValue={plan ? String(plan.price_minor / 100) : ""} required placeholder="300" />
        </div>
      </div>
      <div><Label htmlFor={`d-${plan?.id ?? "new"}`}>Short description (optional)</Label>
        <Input id={`d-${plan?.id ?? "new"}`} name="description" defaultValue={plan?.description ?? ""} maxLength={300} placeholder="e.g. Rent agreements, sale agreements and property notices" /></div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">What it unlocks</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {([["all", "All documents", "Everything in the library"], ["categories", "Fixed categories", "The categories you tick below"], ["choose", "Customer picks", "They choose the category at checkout"]] as const).map(([v, l, hint]) => {
            const off = (main && v !== "all") || (typeLocked && v !== "choose") || (!!plan && plan.subscribers > 0 && plan.scope !== "choose" && v === "choose");
            return (
              <label key={v} className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm", scope === v ? "border-navy-900 ring-1 ring-navy-900" : "border-line", off && "pointer-events-none opacity-50")}>
                <input type="radio" name="scope" value={v} checked={scope === v} onChange={() => setScope(v)} className="sr-only" disabled={off} />
                <span className="flex items-center gap-1.5 font-medium">{v === "choose" && <MousePointerClick className="size-4" />}{l}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </label>
            );
          })}
        </div>
        {scope === "all" && main && <input type="hidden" name="scope" value="all" />}
        {typeLocked && <input type="hidden" name="scope" value="choose" />}
        {typeLocked && <p className="mt-2 text-xs text-muted">{plan!.subscribers} people hold this plan, so its type and how many categories they pick can&apos;t change.</p>}
        {scope === "choose" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <Label htmlFor={`cc-${plan?.id ?? "new"}`} className="mb-0">Customer picks</Label>
            <Input id={`cc-${plan?.id ?? "new"}`} name="choose_count" type="number" min={1} max={20} value={pickCount} onChange={(e) => setPickCount(e.target.value)} readOnly={typeLocked} className="w-20" />
            <span className="text-muted">{pickCount === "1" ? "category" : "categories"} for this price</span>
          </div>
        )}
        {scope !== "all" && (
          <div className="mt-3 grid gap-x-4 gap-y-1.5 rounded-lg border border-line p-3 sm:grid-cols-2">
            {scope === "choose" && <p className="text-xs text-muted sm:col-span-2"><b>Which categories can they pick from?</b> Leave everything unticked to offer every main category (new main categories are added automatically).</p>}
            {top.map((c) => (
              <div key={c.id}>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" name="category" value={c.id} defaultChecked={plan?.categories.includes(c.id)} className="size-4 accent-navy-900" />{c.name_en}
                </label>
                {kids(c.id).map((k) => (
                  <label key={k.id} className="ms-6 flex items-center gap-2 text-sm text-muted">
                    <input type="checkbox" name="category" value={k.id} defaultChecked={plan?.categories.includes(k.id)} className="size-4 accent-navy-900" />{k.name_en}
                  </label>
                ))}
              </div>
            ))}
            <p className="text-xs text-muted sm:col-span-2">{scope === "choose" ? "Picking a category also unlocks its sub-categories." : "Ticking a category also unlocks its sub-categories."}</p>
          </div>
        )}
      </fieldset>

      <div><Label htmlFor={`f-${plan?.id ?? "new"}`}>What&apos;s included (one per line, shown to customers)</Label>
        <textarea id={`f-${plan?.id ?? "new"}`} name="features" rows={3} defaultValue={(plan?.features ?? []).join("\n")} className="w-full rounded-lg border border-line px-3 py-2 text-sm" /></div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div><Label htmlFor={`a-${plan?.id ?? "new"}`}>AI drafts per month</Label>
          <Input id={`a-${plan?.id ?? "new"}`} name="ai_drafts" type="number" min={0} max={1000} defaultValue={plan?.ai_drafts_per_month ?? 3} />
          <p className="mt-1 text-xs text-muted">0 = no AI drafting on this plan.</p></div>
        <div><Label htmlFor={`o-${plan?.id ?? "new"}`}>Position</Label>
          <Input id={`o-${plan?.id ?? "new"}`} name="sort_order" type="number" defaultValue={plan?.sort_order ?? 10} />
          <p className="mt-1 text-xs text-muted">Lower shows first.</p></div>
        {provider && (
          <div><input type="hidden" name="provider" value={provider.id} />
            <Label htmlFor={`pp-${plan?.id ?? "new"}`}>{provider.label} plan ID</Label>
            <Input id={`pp-${plan?.id ?? "new"}`} name="provider_plan_id" defaultValue={plan?.provider_plan_ids[provider.id] ?? ""} placeholder="plan_…" className="font-mono" />
            <p className="mt-1 text-xs text-muted">Create a monthly plan at this price in {provider.label}.</p></div>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_active" defaultChecked={plan?.is_active ?? true} className="size-4 accent-navy-900" />Offer this plan to customers
      </label>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.ok}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : plan ? "Save plan" : "Create plan"}</Button>
        <Button type="button" variant="outline" onClick={onDone}>Close</Button>
      </div>
    </form>
  );
}
