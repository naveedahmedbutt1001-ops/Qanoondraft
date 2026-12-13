"use client";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CheckoutButton({ disabled, label, plan = "monthly", variant, categories }: { disabled?: boolean; label: string; plan?: string; variant?: "outline"; categories?: string[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(categories ? { plan, categories } : { plan }) });
      const body = (await res.json()) as { redirectUrl?: string; error?: string };
      if (!res.ok || !body.redirectUrl) throw new Error(body.error ?? "Could not start checkout");
      window.location.assign(body.redirectUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start checkout");
      setBusy(false);
    }
  }

  return (
    <div className="mt-6">
      <Button size="lg" variant={variant} className="w-full" onClick={start} disabled={disabled || busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Lock />} {label}
      </Button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
