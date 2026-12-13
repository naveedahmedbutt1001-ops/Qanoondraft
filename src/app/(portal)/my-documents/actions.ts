"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { deleteDocument, duplicateToDraft, generateDocuments, getOwnedDocument, openFormData } from "@/lib/documents/service";
import type { Lang } from "@/lib/engine";
import { z } from "zod";
import { reapplyLawyerWording, requestLawyerReview, restoreOriginalWording, revokeReviewLink } from "@/lib/documents/lawyer-review";
import { rateLimit } from "@/lib/rate-limit";
import { cancelUnpaid, startPaidReview } from "@/lib/paid-review";

export async function deleteDocumentAction(form: FormData) {
  const { user } = await getAccount();
  const ok = await deleteDocument(await supabaseServer(), user.id, String(form.get("id")));
  revalidatePath("/my-documents");
  redirect(ok ? "/my-documents?deleted=1" : "/my-documents?error=delete");
}

export async function duplicateDocumentAction(form: FormData) {
  const { user } = await getAccount();
  const r = await duplicateToDraft(await supabaseServer(), user.id, String(form.get("id")));
  if (!r) redirect("/my-documents?error=duplicate");
  redirect(`/create/${r.slug}/form?draft=${r.draftId}`);
}

/** Generate the same answers in the other language (same template version, if still published). */
export async function otherLanguageAction(form: FormData) {
  const account = await getAccount();
  if (!account.canGenerate) redirect("/subscription");
  const db = await supabaseServer();
  const doc = await getOwnedDocument(db, account.user.id, String(form.get("id")));
  if (!doc) redirect("/my-documents");
  const lang = (doc.language === "en" ? "ur" : "en") as Lang;
  const r = await generateDocuments(db, account.user.id, {
    versionId: doc.template_version_id, data: openFormData(account.user.id, doc.form_data_ciphertext), languages: [lang],
  });
  if (r.ok) redirect(`/my-documents/${r.documentIds[0]}?created=1`);
  redirect(`/my-documents/${doc.id}?error=${r.reason}`);
}

export async function deleteDraftAction(form: FormData) {
  const { user } = await getAccount();
  await (await supabaseServer()).from("saved_drafts").delete().eq("id", String(form.get("id"))).eq("user_id", user.id);
  revalidatePath("/drafts");
}

/* ---------------- Optional review by the user's own lawyer ---------------- */

export type ReviewRequestState = { ok?: string; error?: string };

export async function requestReviewAction(_: ReviewRequestState, form: FormData): Promise<ReviewRequestState> {
  const account = await getAccount();
  const p = z.object({
    id: z.string().uuid(),
    lawyerName: z.string().trim().min(2, "Enter your lawyer's name").max(120),
    lawyerEmail: z.string().trim().toLowerCase().email("Enter a valid email address"),
    lawyerPhone: z.string().trim().max(20).optional().refine((v) => !v || /^[+0-9 ()-]{7,20}$/.test(v), "Enter a valid phone number, or leave it empty"),
    message: z.string().trim().max(1000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  if (p.data.lawyerEmail === account.user.email.toLowerCase()) return { error: "Enter your lawyer's email address, not your own." };
  if (!(await rateLimit(`review-req:${account.user.id}`, 10, 3600))) return { error: "You've sent many review requests recently. Please try again later." };
  const r = await requestLawyerReview(await supabaseServer(), { id: account.user.id, name: account.profile?.full_name ?? account.user.email, email: account.user.email },
    { documentId: p.data.id, lawyerName: p.data.lawyerName, lawyerEmail: p.data.lawyerEmail, lawyerPhone: p.data.lawyerPhone || undefined, message: p.data.message });
  revalidatePath(`/my-documents/${p.data.id}`);
  return r.ok ? { ok: `Sent to ${p.data.lawyerName}. You'll be notified when they respond.` } : { error: r.error };
}

export async function restoreOriginalAction(form: FormData) {
  const { user } = await getAccount();
  const id = String(form.get("id"));
  await restoreOriginalWording(await supabaseServer(), user.id, id);
  revalidatePath(`/my-documents/${id}`);
}

export async function reapplyLawyerAction(form: FormData) {
  const { user } = await getAccount();
  const id = String(form.get("id"));
  await reapplyLawyerWording(await supabaseServer(), user.id, id, String(form.get("review")));
  revalidatePath(`/my-documents/${id}`);
}

export async function revokeReviewAction(form: FormData) {
  const { user } = await getAccount();
  await revokeReviewLink(await supabaseServer(), user.id, String(form.get("link")));
  revalidatePath(`/my-documents/${String(form.get("id"))}`);
}

/* ---------------- Paid review by our own lawyers ---------------- */

export type PaidReviewState = { error?: string };

export async function startPaidReviewAction(_: PaidReviewState, form: FormData): Promise<PaidReviewState> {
  const account = await getAccount();
  const p = z.object({
    id: z.string().uuid(),
    note: z.string().trim().max(1000, "Keep the note under 1,000 characters.").optional(),
    test: z.string().optional(),
    attestation: z.enum(["none", "notary", "gazetted"]).default("none"),
    posted: z.string().optional(),
    dName: z.string().trim().max(120).optional(),
    dPhone: z.string().trim().max(20).optional(),
    dAddress: z.string().trim().max(400).optional(),
    dCity: z.string().trim().max(80).optional(),
    dPostcode: z.string().trim().max(5).optional(),
    people: z.string().max(20000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const posted = p.data.posted === "on" || p.data.attestation !== "none";
  let delivery: { name: string; phone: string; address: string; city: string; postcode?: string } | undefined;
  if (posted) {
    const d = p.data;
    if (!d.dName || d.dName.length < 2) return { error: "Enter the name of the person receiving the document." };
    if (!d.dPhone || !/^[+0-9 ()-]{7,20}$/.test(d.dPhone)) return { error: "Enter a phone number for the courier." };
    if (!d.dAddress || d.dAddress.length < 5) return { error: "Enter the full delivery address." };
    if (!d.dCity || d.dCity.length < 2) return { error: "Enter the city." };
    if (d.dPostcode && !/^\d{5}$/.test(d.dPostcode)) return { error: "The postal code has 5 digits (or leave it empty)." };
    delivery = { name: d.dName, phone: d.dPhone, address: d.dAddress, city: d.dCity, postcode: d.dPostcode || undefined };
  }
  const people = z.array(z.object({
    name: z.string().trim().min(2, "Enter each person's name as on their ID.").max(120),
    type: z.enum(["cnic", "nicop", "passport"]),
    front: z.string().max(200), back: z.string().max(200).optional(),
  })).max(20, "At most 20 people.").safeParse((() => { try { return JSON.parse(p.data.people || "[]"); } catch { return null; } })());
  if (!people.success) return { error: people.error.issues[0]?.message ?? "Check the ID details." };
  if (!account.user.verified) return { error: "Please verify your email address first." };
  if (!(await rateLimit(`paid-review:${account.user.id}`, 10, 3600))) return { error: "Too many attempts. Please try again later." };
  const r = await startPaidReview(await supabaseServer(), { id: account.user.id, isSuperAdmin: account.roles.includes("super_admin") },
    { documentId: p.data.id, note: p.data.note, test: p.data.test === "1", attestation: p.data.attestation, posted, delivery, ids: posted ? people.data : [] });
  if (!r.ok) return { error: r.error };
  redirect(r.redirectUrl);
}

export async function cancelPaidReviewAction(form: FormData) {
  const { user } = await getAccount();
  await cancelUnpaid(await supabaseServer(), user.id, String(form.get("order")));
  revalidatePath(`/my-documents/${String(form.get("id"))}`);
}
