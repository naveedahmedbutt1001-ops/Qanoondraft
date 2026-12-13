import { Badge } from "@/components/ui/primitives";
import type { Entitlement } from "@/lib/account";

const MAP: Record<Entitlement, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "gold" }> = {
  active: { label: "Active", tone: "success" },
  canceled_in_period: { label: "Cancelled — active until period end", tone: "gold" },
  past_due: { label: "Payment failed — retrying", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  none: { label: "No subscription", tone: "neutral" },
};

export function SubscriptionBadge({ entitlement }: { entitlement: Entitlement }) {
  const m = MAP[entitlement];
  return <Badge tone={m.tone} className="text-sm">{m.label}</Badge>;
}
