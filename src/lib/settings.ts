import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/server";

export type AnnouncementTone = "info" | "success" | "warning" | "urgent";
export type AnnouncementAudience = "everyone" | "signed_in" | "visitors";
export interface Announcement {
  enabled: boolean;
  text_en: string;
  text_ur?: string;
  tone: AnnouncementTone;
  link_url?: string;
  link_label?: string;
  audience: AnnouncementAudience;
  starts_at?: string | null;
  ends_at?: string | null;
  dismissible?: boolean;
}

export interface PublicPlan { name: string; price_minor: number; currency: string; interval_months: number; features: string[]; is_active: boolean }

const DEFAULT_PLAN: PublicPlan = { name: "Monthly", price_minor: 120000, currency: "PKR", interval_months: 1, features: [], is_active: true };
const DEFAULT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com";

/** Accepts the old plain-string form and the structured form. */
export function normalizeAnnouncement(v: unknown): Announcement | null {
  if (!v) return null;
  if (typeof v === "string") return v.trim() ? { enabled: true, text_en: v.trim(), tone: "info", audience: "signed_in", dismissible: true } : null;
  if (typeof v !== "object") return null;
  const a = v as Partial<Announcement>;
  if (!a.text_en?.trim()) return null;
  return {
    enabled: a.enabled !== false,
    text_en: a.text_en.trim(),
    text_ur: a.text_ur?.trim() || undefined,
    tone: (["info", "success", "warning", "urgent"] as const).includes(a.tone as AnnouncementTone) ? (a.tone as AnnouncementTone) : "info",
    link_url: a.link_url?.trim() || undefined,
    link_label: a.link_label?.trim() || undefined,
    audience: (["everyone", "signed_in", "visitors"] as const).includes(a.audience as AnnouncementAudience) ? (a.audience as AnnouncementAudience) : "everyone",
    starts_at: a.starts_at || null,
    ends_at: a.ends_at || null,
    dismissible: a.dismissible !== false,
  };
}

/** Is the announcement switched on and inside its date window right now? */
export function isAnnouncementLive(a: Announcement | null, now = new Date()): a is Announcement {
  if (!a || !a.enabled) return false;
  if (a.starts_at && new Date(a.starts_at) > now) return false;
  if (a.ends_at && new Date(a.ends_at) < now) return false;
  return true;
}

export interface PublicPlanEntry {
  code: string; name: string; description: string | null; price_minor: number; scope: "all" | "categories" | "choose";
  /** For "choose" plans: how many categories the customer picks. */
  choose_count?: number;
  features: string[]; ai_drafts_per_month: number; categories: { id: string; name_en: string; name_ur: string }[];
}
export interface SiteSettings { support_email: string; announcement: Announcement | null; plan: PublicPlan; plans: PublicPlanEntry[] }

/**
 * What every visitor may see. Read through the public_site_settings() SQL
 * function with the public (anon) key, so it works without the service role.
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.rpc("public_site_settings");
    if (error || !data) throw error ?? new Error("no settings");
    const d = data as { support_email?: unknown; announcement?: unknown; plan?: Partial<PublicPlan> | null; plans?: PublicPlanEntry[] };
    return {
      support_email: typeof d.support_email === "string" ? d.support_email : DEFAULT_EMAIL,
      announcement: normalizeAnnouncement(d.announcement),
      plan: { ...DEFAULT_PLAN, ...(d.plan ?? {}), features: Array.isArray(d.plan?.features) ? (d.plan!.features as string[]) : [] },
      plans: Array.isArray(d.plans) ? d.plans.map((p) => ({ ...p, features: Array.isArray(p.features) ? p.features : [], categories: p.categories ?? [], choose_count: p.choose_count ?? 1 })) : [],
    };
  } catch {
    return { support_email: DEFAULT_EMAIL, announcement: null, plan: DEFAULT_PLAN, plans: [] };
  }
});

/** Server-internal settings (cron, rate limits). Falls back to defaults if unreadable. */
const INTERNAL = { draft_retention_days: 180, generation_rate_per_hour: 20 };
export const getSettings = cache(async () => {
  const site = await getSiteSettings();
  const out = { ...INTERNAL, support_email: site.support_email };
  try {
    const { data } = await supabaseAdmin().from("system_settings").select("key,value").in("key", Object.keys(INTERNAL));
    for (const r of data ?? []) if (typeof r.value === "number") (out as Record<string, unknown>)[r.key] = r.value;
  } catch { /* defaults */ }
  return out;
});

/** "PKR 1,200" from minor units. */
export function priceLabel(plan: { price_minor: number; currency?: string }): string {
  const major = plan.price_minor / 100;
  return `${plan.currency ?? "PKR"} ${major.toLocaleString("en-PK", { maximumFractionDigits: major % 1 ? 2 : 0 })}`;
}

/** Public prices of the "our lawyer" package (for the home page). */
export interface PublicPaidReview { enabled: boolean; reviewMinor: number; attestMinor: number; deliveryMinor: number; turnaroundText: string; deliveryText: string; stampIncludedMinor: number }
export const getPublicPaidReview = cache(async (): Promise<PublicPaidReview | null> => {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await db.rpc("paid_review_settings");
    const v = (data ?? {}) as Record<string, unknown>;
    const n = (k: string, d: number) => (typeof v[k] === "number" ? (v[k] as number) : d);
    const attest = [v.notary_enabled ? n("notary_minor", 0) : null, v.gazetted_enabled ? n("gazetted_minor", 0) : null].filter((x): x is number => x !== null);
    return {
      enabled: v.enabled === true, reviewMinor: n("review_minor", 50000), attestMinor: attest.length ? Math.min(...attest) : 0,
      deliveryMinor: v.delivery_enabled ? n("delivery_minor", 0) : 0, stampIncludedMinor: n("stamp_included_minor", 30000),
      turnaroundText: typeof v.turnaround_text === "string" ? v.turnaround_text : "24–48 hours",
      deliveryText: typeof v.delivery_text === "string" ? v.delivery_text : "3–5 working days",
    };
  } catch { return null; }
});
