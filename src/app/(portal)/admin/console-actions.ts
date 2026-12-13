"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import type { Announcement } from "@/lib/settings";

export type FormState = { ok?: string; error?: string };

/** Turn SQL error codes into sentences an admin can act on. */
function friendly(msg: string): string {
  const map: Record<string, string> = {
    FORBIDDEN: "Only a super admin can change this.",
    PRICE_OUT_OF_RANGE: "Enter a price between PKR 1 and PKR 1,000,000.",
    NAME_REQUIRED: "Give the plan a name.",
    INVALID_EMAIL: "That email address doesn't look right.",
    INVALID_NUMBER: "Enter a whole number between 1 and 3650.",
    ANNOUNCEMENT_TOO_LONG: "Keep the announcement under 300 characters.",
  };
  const code = Object.keys(map).find((k) => msg.includes(k));
  if (code) return map[code];
  if (/function .* does not exist|schema cache/i.test(msg)) return "The database is missing migration 0007_admin_console.sql. Run it in the Supabase SQL editor.";
  return msg.replace(/^.*?:\s*/, "") || "Something went wrong.";
}

const revalidateSite = () => { revalidatePath("/", "layout"); };

// ---------------------------------------------------------------- announcement
const announcementSchema = z.object({
  enabled: z.string().optional().transform((v) => v === "on"),
  text_en: z.string().trim().min(3, "Write the message (at least 3 characters).").max(300, "Keep it under 300 characters."),
  text_ur: z.string().trim().max(300).optional().default(""),
  tone: z.enum(["info", "success", "warning", "urgent"]).default("info"),
  link_url: z.string().trim().max(500).optional().default("")
    .refine((v) => !v || /^(https?:\/\/|\/)/.test(v), "Link must start with https:// or / (a page on this site)."),
  link_label: z.string().trim().max(40).optional().default(""),
  audience: z.enum(["everyone", "signed_in", "visitors"]).default("everyone"),
  starts_at: z.string().optional().default(""),
  ends_at: z.string().optional().default(""),
  dismissible: z.string().optional().transform((v) => v === "on"),
});

/** datetime-local inputs carry no zone: the admin types Pakistan time. */
const pkt = (v: string) => (v ? new Date(`${v}:00+05:00`).toISOString() : null);

export async function saveAnnouncementAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(["super_admin"]);
  const p = announcementSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const a: Announcement = { ...p.data, starts_at: pkt(p.data.starts_at), ends_at: pkt(p.data.ends_at),
    text_ur: p.data.text_ur || undefined, link_url: p.data.link_url || undefined, link_label: p.data.link_label || undefined };
  if (a.starts_at && a.ends_at && a.ends_at <= a.starts_at) return { error: "The end time must be after the start time." };
  const { error } = await (await supabaseServer()).rpc("admin_save_setting", { p_key: "announcement", p_value: a });
  if (error) return { error: friendly(error.message) };
  revalidateSite();
  return { ok: a.enabled ? "Saved. The announcement bar is live." : "Saved. The announcement bar is switched off." };
}

export async function clearAnnouncementAction(): Promise<FormState> {
  await requireAdmin(["super_admin"]);
  const { error } = await (await supabaseServer()).rpc("admin_save_setting", { p_key: "announcement", p_value: null });
  if (error) return { error: friendly(error.message) };
  revalidateSite();
  return { ok: "Announcement removed." };
}

// ---------------------------------------------------------------- pricing
const pricingSchema = z.object({
  price: z.string().trim().transform((v) => Number(v.replace(/[,\s]/g, "")))
    .refine((n) => Number.isFinite(n) && n >= 1 && n <= 1_000_000, "Enter a price between PKR 1 and PKR 1,000,000."),
  name: z.string().trim().min(1, "Give the plan a name.").max(60),
  features: z.string().max(2000).optional().default(""),
  is_active: z.string().optional().transform((v) => v === "on"),
  provider: z.enum(["safepay", "whop"]).optional(),
  provider_plan_id: z.string().trim().max(80).optional().default("")
    .refine((v) => !v || /^plan_[A-Za-z0-9_-]+$/.test(v), "A plan id looks like plan_XXXXXXXX."),
});

export async function savePricingAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(["super_admin"]);
  const p = pricingSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const features = p.data.features.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const { error } = await (await supabaseServer()).rpc("admin_update_plan", {
    p_price_minor: Math.round(p.data.price * 100), p_name: p.data.name, p_features: features, p_is_active: p.data.is_active,
    p_provider_plan_ids: p.data.provider && p.data.provider_plan_id ? { [p.data.provider]: p.data.provider_plan_id } : null,
  });
  if (error) return { error: friendly(error.message) };
  revalidateSite();
  revalidatePath("/admin/pricing");
  return { ok: `Saved. New subscribers pay PKR ${p.data.price.toLocaleString("en-PK")} per month; existing subscribers keep their current price.` };
}

// ---------------------------------------------------------------- plans (all-access and category plans)
const planSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(1, "Give the plan a name.").max(60),
  description: z.string().trim().max(300).optional().default(""),
  price: z.string().trim().transform((v) => Number(v.replace(/[,\s]/g, "")))
    .refine((n) => Number.isFinite(n) && n >= 1 && n <= 1_000_000, "Enter a price between PKR 1 and PKR 1,000,000."),
  scope: z.enum(["all", "categories", "choose"]),
  choose_count: z.coerce.number().int().min(1, "Customers pick at least 1 category.").max(20).default(1),
  features: z.string().max(2000).optional().default(""),
  ai_drafts: z.coerce.number().int().min(0).max(1000).default(0),
  sort_order: z.coerce.number().int().min(-1000).max(1000).default(0),
  is_active: z.string().optional().transform((v) => v === "on"),
  provider: z.enum(["safepay", "whop"]).optional(),
  provider_plan_id: z.string().trim().max(80).optional().default("")
    .refine((v) => !v || /^plan_[A-Za-z0-9_-]+$/.test(v), "A plan id looks like plan_XXXXXXXX."),
});

export async function savePlanAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(["super_admin"]);
  const raw = Object.fromEntries([...form.entries()].filter(([k]) => k !== "category"));
  const p = planSchema.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  const categories = form.getAll("category").map(String).filter((c) => /^[0-9a-f-]{36}$/i.test(c));
  if (p.data.scope === "categories" && !categories.length) return { error: "Tick at least one category, or choose “All documents”." };
  const { error } = await (await supabaseServer()).rpc("admin_save_plan", {
    p_id: p.data.id || null, p_name: p.data.name, p_description: p.data.description, p_price_minor: Math.round(p.data.price * 100),
    p_scope: p.data.scope, p_categories: categories, p_is_active: p.data.is_active, p_sort: p.data.sort_order, p_ai_drafts: p.data.ai_drafts,
    p_choose_count: p.data.scope === "choose" ? p.data.choose_count : 1,
    p_features: p.data.features.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 12),
    p_provider_plan_ids: p.data.provider && p.data.provider_plan_id ? { [p.data.provider]: p.data.provider_plan_id } : null,
  });
  if (error) {
    if (error.message.includes("MAIN_PLAN_IS_ALL_ACCESS")) return { error: "The main plan always covers all documents. Create a new plan for single categories." };
    if (error.message.includes("CATEGORIES_REQUIRED")) return { error: "Tick at least one category." };
    if (error.message.includes("CHOOSE_NEEDS_MORE_CATEGORIES")) return { error: "Offer more categories than customers pick, or untick all to offer every main category." };
    if (error.message.includes("CHOOSE_PLAN_HAS_SUBSCRIBERS")) return { error: "People hold this plan, so its type and the number of categories they pick can't change. You can still change the price, name and wording, or create a new plan." };
    return { error: friendly(error.message) };
  }
  revalidateSite();
  revalidatePath("/admin/pricing");
  return { ok: p.data.id ? "Plan saved. Existing subscribers keep the price they signed up at." : "Plan created. It's now offered on the Subscription page." };
}

// ---------------------------------------------------------------- general settings
const settingsSchema = z.object({
  support_email: z.string().trim().email("Enter a valid support email."),
  draft_retention_days: z.coerce.number().int().min(7, "Keep drafts at least 7 days.").max(3650),
  generation_rate_per_hour: z.coerce.number().int().min(1).max(500),
});

export async function saveSettingsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(["super_admin"]);
  const p = settingsSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const db = await supabaseServer();
  for (const [key, value] of Object.entries(p.data)) {
    const { error } = await db.rpc("admin_save_setting", { p_key: key, p_value: value });
    if (error) return { error: friendly(error.message) };
  }
  revalidateSite();
  return { ok: "Settings saved." };
}
