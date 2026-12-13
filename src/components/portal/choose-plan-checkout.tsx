"use client";
import { useState } from "react";
import { CheckoutButton } from "@/components/portal/checkout-button";

type Option = { id: string; name_en: string; owned: boolean };

/** "Pick a category" plan: choose the category (or categories), then pay. */
export function ChoosePlanCheckout({ plan, count, options, preselect, label, disabled, paymentsOn }: {
  plan: string; count: number; options: Option[]; preselect?: string; label: string; disabled?: boolean; paymentsOn: boolean;
}) {
  const first = options.find((o) => o.id === preselect && !o.owned)?.id ?? "";
  const [picks, setPicks] = useState<string[]>(() => Array.from({ length: count }, (_, i) => (i === 0 ? first : "")));
  const set = (i: number, v: string) => setPicks((p) => p.map((x, j) => (j === i ? v : x)));
  const done = picks.every(Boolean) && new Set(picks).size === count;

  return (
    <div className="mt-4 space-y-2">
      {picks.map((v, i) => (
        <div key={i}>
          <label htmlFor={`pick-${plan}-${i}`} className="mb-1 block text-sm font-medium text-ink">
            {count === 1 ? "Choose your category" : `Category ${i + 1}`}
          </label>
          <select id={`pick-${plan}-${i}`} value={v} onChange={(e) => set(i, e.target.value)}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
            <option value="">Select…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id} disabled={o.owned || (picks.includes(o.id) && o.id !== v)}>
                {o.name_en}{o.owned ? " (you have this)" : ""}
              </option>
            ))}
          </select>
        </div>
      ))}
      {count > 1 && picks.every(Boolean) && !done && <p className="text-sm text-red-700">Pick {count} different categories.</p>}
      {paymentsOn && <CheckoutButton plan={plan} categories={picks} variant="outline" disabled={disabled || !done} label={label} />}
    </div>
  );
}
