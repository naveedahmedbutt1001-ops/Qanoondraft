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
  const price = (label: string, min = 0) => z.coerce.number().min(min, `${label}: enter at least PKR ${min}.`).max(100000, `${label}: that price is too high.`);
  const p = z.object({
    enabled: z.string().optional(),
    review: price("Lawyer review", 1), notary: price("Notary attestation"), gazetted: price("Gazetted officer attestation"), delivery: price("Delivery"),
    stamp: price("Included stamp paper"),
    notaryOn: z.string().optional(), gazettedOn: z.string().optional(), deliveryOn: z.string().optional(),
    hours: z.coerce.number().int().min(1, "Due time must be at least 1 hour.").max(720, "Due time can be at most 30 days."),
    text: z.string().trim().min(1, "Describe the review time, e.g. 24–48 hours.").max(40),
    dtext: z.string().trim().min(1, "Describe the delivery time, e.g. 3–5 working days.").max(40),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const on = (x?: string) => x === "on";
  if ((on(d.notaryOn) || on(d.gazettedOn)) && !on(d.deliveryOn)) return { error: "Attested documents are posted, so switch on postal delivery too." };
  const { error } = await (await supabaseServer()).rpc("admin_save_paid_review_settings", { p: {
    enabled: on(d.enabled), review_minor: Math.round(d.review * 100),
    notary_enabled: on(d.notaryOn), notary_minor: Math.round(d.notary * 100),
    gazetted_enabled: on(d.gazettedOn), gazetted_minor: Math.round(d.gazetted * 100),
    delivery_enabled: on(d.deliveryOn), delivery_minor: Math.round(d.delivery * 100),
    stamp_included_minor: Math.round(d.stamp * 100),
    turnaround_hours: d.hours, turnaround_text: d.text, delivery_text: d.dtext,
  } });
  if (error) return { error: "Could not save the settings." };
  revalidatePath("/admin/paid-reviews");
  return { ok: "Saved. New orders use these prices; paid orders keep theirs." };
}

/** Record the next fulfilment step: attested, dispatched (courier + tracking) or delivered. */
export async function advancePaidReviewAction(form: FormData) {
  await requireAdmin(["super_admin", "legal_reviewer", "support"]);
  const step = String(form.get("step"));
  const { error } = await (await supabaseServer()).rpc("admin_advance_paid_review", {
    p_id: String(form.get("order")), p_step: step,
    p_courier: String(form.get("courier") ?? "") || null, p_tracking: String(form.get("tracking") ?? "") || null,
  });
  revalidatePath("/admin/paid-reviews");
  if (error) {
    const m = error.message.includes("TRACKING_REQUIRED") ? "Enter the courier and tracking number."
      : error.message.includes("NOT_READY") ? "That step isn't next for this order." : "Could not update the order.";
    redirect(`/admin/paid-reviews?error=${encodeURIComponent(m)}`);
  }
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
