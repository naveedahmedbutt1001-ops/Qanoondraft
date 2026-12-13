"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { openPaidReview } from "@/lib/paid-review";

export type SettingsState = { ok?: string; error?: string };

export async function savePaidReviewSettingsAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  await requireAdmin(["super_admin"]);
  const p = z.object({
    enabled: z.string().optional(),
    price: z.coerce.number().min(1, "Enter a price of at least PKR 1.").max(100000, "That price is too high."),
    hours: z.coerce.number().int().min(1, "Due time must be at least 1 hour.").max(720, "Due time can be at most 30 days."),
    text: z.string().trim().min(1, "Describe the turnaround, e.g. 24–48 hours.").max(40),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await (await supabaseServer()).rpc("admin_save_paid_review_settings", {
    p_enabled: p.data.enabled === "on", p_price_minor: Math.round(p.data.price * 100), p_turnaround_hours: p.data.hours, p_turnaround_text: p.data.text,
  });
  if (error) return { error: "Could not save the settings." };
  revalidatePath("/admin/paid-reviews");
  return { ok: "Saved. New orders use these settings; paid orders keep theirs." };
}

/** Start (or continue) an order: opens the review editor. */
export async function openPaidReviewAction(form: FormData) {
  const account = await requireAdmin(["super_admin", "legal_reviewer"]);
  const r = await openPaidReview(await supabaseServer(), {
    id: account.user.id, name: account.profile?.full_name ?? "", email: account.user.email,
  }, String(form.get("order")));
  if (!r.ok) redirect(`/admin/paid-reviews?error=${encodeURIComponent(r.error)}`);
  redirect(r.path);
}

export async function refundPaidReviewAction(form: FormData) {
  await requireAdmin(["super_admin"]);
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) redirect(`/admin/paid-reviews?error=${encodeURIComponent("Give a reason for the refund (the customer sees it).")}`);
  const { error } = await (await supabaseServer()).rpc("admin_refund_paid_review", { p_id: String(form.get("order")), p_reason: reason });
  revalidatePath("/admin/paid-reviews");
  redirect(error ? `/admin/paid-reviews?error=${encodeURIComponent("Could not mark it refunded.")}` : "/admin/paid-reviews?ok=refunded");
}
