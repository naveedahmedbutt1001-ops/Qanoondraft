import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/server";
import { paymentProviders } from "@/lib/payments/registry";
import { SafepayProvider } from "@/lib/payments/safepay";
import type { NormalizedEvent } from "@/lib/payments/types";
import { getOwnedDocument } from "@/lib/documents/service";
import { LINK_DAYS } from "@/lib/documents/lawyer-review";
import { logger } from "@/lib/logger";

/**
 * Paid review by QanoonDraft's own lawyers: a one-off payment per document,
 * then a reviewer works on it in the same editor a customer's own lawyer uses.
 * Payment is confirmed only by a signed Safepay webhook or by asking Safepay
 * about the payment session we created (never by the browser's return alone).
 */

export type Attestation = "none" | "notary" | "gazetted";
export type PaidReviewSettings = {
  enabled: boolean; reviewMinor: number;
  notary: { enabled: boolean; minor: number }; gazetted: { enabled: boolean; minor: number }; delivery: { enabled: boolean; minor: number };
  /** Stamp paper included in the price (default PKR 300); a higher value is charged on top. */
  stampIncludedMinor: number;
  turnaroundHours: number; turnaroundText: string; deliveryText: string;
};
export type PaidReviewOrder = {
  id: string; status: "awaiting_payment" | "queued" | "in_review" | "reviewed" | "attested" | "dispatched" | "delivered" | "completed" | "cancelled" | "refunded";
  price_minor: number; provider: string; note: string | null; paid_at: string | null; due_at: string | null;
  completed_at: string | null; created_at: string; status_reason: string | null; review_link_id: string | null;
  attestation: Attestation; posted: boolean; delivery_city: string | null;
  reviewed_at: string | null; attested_at: string | null; dispatched_at: string | null; delivered_at: string | null;
  courier: string | null; tracking_number: string | null;
};
export type Delivery = { name: string; phone: string; address: string; city: string; postcode?: string };
/** One person named in the document, with their uploaded ID (storage paths from the upload route). */
export type IdDoc = { name: string; type: "cnic" | "nicop" | "passport"; front: string; back?: string };
export const ID_TYPES = { cnic: "CNIC", nicop: "NICOP", passport: "Passport" } as const;

export const ORDER_COLUMNS = "id,status,price_minor,provider,note,paid_at,due_at,completed_at,created_at,status_reason,review_link_id,attestation,posted,delivery_city,reviewed_at,attested_at,dispatched_at,delivered_at,courier,tracking_number";
/** Steps still open (one per document at a time). */
export const OPEN_STATUSES = ["awaiting_payment", "queued", "in_review", "reviewed", "attested", "dispatched"] as const;

/** Total for a choice, or why it can't be bought. Prices come from the admin settings. */
export function quote(s: PaidReviewSettings, attestation: Attestation, posted: boolean, stampValueMinor = 0)
  : { ok: true; totalMinor: number; breakdown: { review: number; attestation: number; delivery: number; stamp: number } } | { ok: false; error: string } {
  if (attestation !== "none" && !posted) return { ok: false, error: "Attested documents are posted to you, so add delivery." };
  if (attestation !== "none" && !s[attestation].enabled) return { ok: false, error: "That attestation option isn't available right now." };
  if (posted && !s.delivery.enabled) return { ok: false, error: "Postal delivery isn't available right now." };
  const b = {
    review: s.reviewMinor, attestation: attestation === "none" ? 0 : s[attestation].minor, delivery: posted ? s.delivery.minor : 0,
    // Printed on stamp paper only when posted; value above the included amount is extra.
    stamp: posted ? Math.max(0, stampValueMinor - s.stampIncludedMinor) : 0,
  };
  return { ok: true, totalMinor: b.review + b.attestation + b.delivery + b.stamp, breakdown: b };
}
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function getPaidReviewSettings(db: SupabaseClient): Promise<PaidReviewSettings> {
  const { data } = await db.rpc("paid_review_settings");
  const v = (data ?? {}) as Record<string, unknown>;
  const n = (k: string, d: number) => (typeof v[k] === "number" ? (v[k] as number) : d);
  return {
    enabled: v.enabled === true,
    reviewMinor: n("review_minor", 50000),
    notary: { enabled: v.notary_enabled === true, minor: n("notary_minor", 50000) },
    gazetted: { enabled: v.gazetted_enabled === true, minor: n("gazetted_minor", 50000) },
    delivery: { enabled: v.delivery_enabled === true, minor: n("delivery_minor", 50000) },
    stampIncludedMinor: n("stamp_included_minor", 30000),
    turnaroundHours: n("turnaround_hours", 48),
    turnaroundText: typeof v.turnaround_text === "string" ? v.turnaround_text : "24–48 hours",
    deliveryText: typeof v.delivery_text === "string" ? v.delivery_text : "3–5 working days",
  };
}

/** The Safepay provider when it can take one-off payments, else null. */
export function orderPayments(): SafepayProvider | null {
  if (env().PAYMENT_PROVIDER !== "safepay") return null;
  const p = paymentProviders().get("safepay");
  return p instanceof SafepayProvider && p.supportsOrders ? p : null;
}

export async function ordersForDocument(userDb: SupabaseClient, documentId: string): Promise<PaidReviewOrder[]> {
  const { data } = await userDb.from("paid_reviews").select(ORDER_COLUMNS).eq("document_id", documentId).order("created_at", { ascending: false });
  return (data ?? []) as PaidReviewOrder[];
}

type Result = { ok: true; redirectUrl: string } | { ok: false; error: string };

/**
 * Create (or reuse) the order and send the customer to pay.
 * `test` lets a super admin queue an order without payment while online payments are off.
 */
export async function startPaidReview(userDb: SupabaseClient, user: { id: string; isSuperAdmin: boolean }, input: {
  documentId: string; note?: string; test?: boolean; attestation: Attestation; posted: boolean; delivery?: Delivery; ids?: IdDoc[];
}): Promise<Result> {
  const doc = await getOwnedDocument(userDb, user.id, input.documentId);
  if (!doc) return { ok: false, error: "Document not found." };
  const settings = await getPaidReviewSettings(userDb);
  if (!settings.enabled) return { ok: false, error: "Reviews by our lawyers aren't available right now." };
  const stampValue = Number((doc.legal_documents as unknown as { stamp_paper_minor?: number | null } | null)?.stamp_paper_minor ?? 0);
  const q = quote(settings, input.attestation, input.posted, stampValue);
  if (!q.ok) return q;
  if (input.posted && !input.delivery) return { ok: false, error: "Enter the delivery address." };
  // Stamp paper and attestation need the ID of everyone named in the document.
  const ids = input.ids ?? [];
  if (input.posted && !ids.length) return { ok: false, error: "Upload the ID card of every person named in the document." };
  const mine = (path?: string) => !!path && new RegExp(`^ids/${user.id}/[0-9a-f-]{36}\\.(jpg|png|pdf)$`).test(path);
  for (const p of ids) {
    if (!mine(p.front) || (p.type !== "passport" && !mine(p.back))) return { ok: false, error: `Upload both sides of ${p.name}'s ${ID_TYPES[p.type]}.` };
  }
  const details = {
    attestation: input.attestation, posted: input.posted, price_breakdown: q.breakdown,
    delivery_name: input.posted ? input.delivery!.name : null, delivery_phone: input.posted ? input.delivery!.phone : null,
    delivery_address: input.posted ? input.delivery!.address : null, delivery_city: input.posted ? input.delivery!.city : null,
    delivery_postcode: input.posted ? input.delivery!.postcode || null : null,
    stamp_paper_minor: input.posted ? stampValue : 0,
  };
  const saveIds = async (orderId: string) => {
    await admin.from("paid_review_ids").delete().eq("order_id", orderId);
    if (!ids.length) return true;
    const { error } = await admin.from("paid_review_ids").insert(ids.map((p) => ({
      order_id: orderId, person_name: p.name, id_type: p.type, front_path: p.front, back_path: p.type === "passport" ? p.back ?? null : p.back,
    })));
    return !error;
  };
  const admin = supabaseAdmin();
  const note = input.note?.trim().slice(0, 1000) || null;
  const app = env().NEXT_PUBLIC_APP_URL;
  const back = `${app}/my-documents/${doc.id}`;

  const { data: open } = await admin.from("paid_reviews").select("id,status")
    .eq("document_id", doc.id).in("status", [...OPEN_STATUSES]).maybeSingle();
  if (open && open.status !== "awaiting_payment") return { ok: false, error: "This document is already with our lawyer." };

  const pay = orderPayments();
  if (!pay) {
    if (!(input.test && user.isSuperAdmin)) return { ok: false, error: "Online payment isn't switched on yet. Please try again later." };
    // Admin test order: queued without payment, so the reviewer workflow can be tried.
    if (open) await admin.from("paid_reviews").update({ status: "cancelled", status_reason: "replaced by a test order" }).eq("id", open.id);
    const tracker = `test_${randomBytes(12).toString("hex")}`;
    const { data: row, error } = await admin.from("paid_reviews").insert({
      user_id: user.id, document_id: doc.id, price_minor: 0, provider: "complimentary", provider_tracker: tracker, note, ...details,
    }).select("id").single();
    if (error || !row) return { ok: false, error: "Could not create the review request." };
    if (!(await saveIds(row.id))) return { ok: false, error: "Could not save the ID documents." };
    await admin.rpc("mark_paid_review_paid", { p_id: row.id, p_tracker: tracker, p_transaction: "admin-test" });
    return { ok: true, redirectUrl: `${back}?paid_review=${row.id}#lawyer-review` };
  }

  // Reuse an unpaid order (new payment session) or create one.
  let orderId = open?.id as string | undefined;
  if (orderId) {
    const { error } = await admin.from("paid_reviews").update({ note, price_minor: q.totalMinor, ...details }).eq("id", orderId);
    if (error) return { ok: false, error: "Could not update your request." };
  } else {
    const { data: row, error } = await admin.from("paid_reviews").insert({
      user_id: user.id, document_id: doc.id, price_minor: q.totalMinor, provider: "safepay", note, ...details,
    }).select("id").single();
    if (error || !row) return { ok: false, error: error?.code === "23505" ? "This document is already with our lawyer." : "Could not create the review request." };
    orderId = row.id as string;
  }
  if (!(await saveIds(orderId))) return { ok: false, error: "Could not save the ID documents." };
  try {
    const session = await pay.createOrderCheckout({
      orderId, amountMinor: q.totalMinor,
      returnUrl: `${back}?paid_review=${orderId}`, cancelUrl: `${back}?paid_review_cancelled=1`,
    });
    await admin.from("paid_reviews").update({ provider_tracker: session.tracker }).eq("id", orderId);
    await admin.from("audit_logs").insert({ actor_id: user.id, action: "paid_review.checkout", entity_type: "paid_review", entity_id: orderId,
      metadata: { price_minor: q.totalMinor, attestation: input.attestation, posted: input.posted } });
    return { ok: true, redirectUrl: session.redirectUrl };
  } catch (e) {
    logger.error("paid_review.checkout_failed", { error: String(e) });
    return { ok: false, error: "We couldn't start the payment. Please try again in a few minutes." };
  }
}

/** Back from Safepay: confirm with Safepay itself (the webhook may be a little behind). */
export async function confirmOnReturn(userId: string, orderId: string): Promise<"paid" | "pending" | "none"> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return "none";
  const admin = supabaseAdmin();
  const { data: o } = await admin.from("paid_reviews").select("id,status,provider_tracker,user_id").eq("id", orderId).maybeSingle();
  if (!o || o.user_id !== userId) return "none";
  if (o.status !== "awaiting_payment") return o.status === "cancelled" ? "none" : "paid";
  const pay = orderPayments();
  if (!pay || !o.provider_tracker) return "pending";
  if ((await pay.trackerPaid(o.provider_tracker)) !== true) return "pending";
  const { data } = await admin.rpc("mark_paid_review_paid", { p_id: o.id, p_tracker: o.provider_tracker, p_transaction: o.provider_tracker });
  return data === "applied" || data === "duplicate" ? "paid" : "pending";
}

/** Signed "payment.succeeded" webhook for a one-off payment. */
export async function applyOrderPayment(ev: NormalizedEvent): Promise<"applied" | "duplicate" | "ignored" | "rejected" | "unmatched"> {
  const admin = supabaseAdmin();
  const tracker = ev.orderTracker;
  if (!tracker) return "ignored";
  let q = admin.from("paid_reviews").select("id,status,provider_tracker,price_minor");
  q = ev.reference && /^[0-9a-f-]{36}$/i.test(ev.reference) ? q.eq("id", ev.reference) : q.eq("provider_tracker", tracker);
  const { data: o } = await q.maybeSingle();
  if (!o) {
    // Not one of our review orders (e.g. a subscription charge reported twice): nothing to do.
    if (!ev.reference) return "ignored";
    await admin.rpc("record_unapplied_event", { p_provider: ev.provider, p_event_id: ev.eventId, p_event_type: ev.rawType, p_payload: ev.sanitizedPayload, p_error: "no matching review order" });
    return "unmatched";
  }
  const reject = async (why: string) => {
    await admin.rpc("record_unapplied_event", { p_provider: ev.provider, p_event_id: ev.eventId, p_event_type: ev.rawType, p_payload: ev.sanitizedPayload, p_error: why });
    logger.error("paid_review.rejected_payment", { order: o.id, reason: why });
    return "rejected" as const;
  };
  if (o.provider_tracker !== tracker) return reject("payment session does not match the order");
  // We set the amount when creating the session; it must come back unchanged (paisa, or rupees).
  if (ev.amountMinor !== undefined && ev.amountMinor !== o.price_minor && ev.amountMinor * 100 !== o.price_minor) {
    return reject(`amount ${ev.amountMinor} does not match price ${o.price_minor}`);
  }
  if (ev.currency && ev.currency.toUpperCase() !== "PKR") return reject(`currency ${ev.currency}`);
  const pay = orderPayments();
  if (pay && (await pay.trackerPaid(tracker)) === false) return reject("Safepay reports the session as unpaid");
  const { data, error } = await admin.rpc("mark_paid_review_paid", { p_id: o.id, p_tracker: tracker, p_transaction: ev.transactionId ?? tracker });
  if (error) throw new Error(`mark_paid_review_paid failed: ${error.message}`);
  logger.info("paid_review.paid", { order: o.id, result: data });
  return data === "applied" ? "applied" : data === "duplicate" ? "duplicate" : "rejected";
}

export async function cancelUnpaid(userDb: SupabaseClient, userId: string, orderId: string) {
  const { data } = await userDb.from("paid_reviews").select("id").eq("id", orderId).eq("user_id", userId).eq("status", "awaiting_payment").maybeSingle();
  if (!data) return false;
  await supabaseAdmin().from("paid_reviews").update({ status: "cancelled", status_reason: "cancelled by customer" }).eq("id", orderId).eq("status", "awaiting_payment");
  return true;
}

/**
 * A reviewer starts or re-opens an order: returns a fresh link to the review editor.
 * The role check and assignment happen in admin_start_paid_review (as the signed-in user).
 */
export async function openPaidReview(userDb: SupabaseClient, staff: { id: string; name: string; email: string }, orderId: string)
  : Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const { data: started, error } = await userDb.rpc("admin_start_paid_review", { p_id: orderId });
  if (error || !started) {
    const m = error?.message ?? "";
    return { ok: false, error: m.includes("ASSIGNED_TO_SOMEONE_ELSE") ? "Another reviewer is working on this order."
      : m.includes("ORDER_NOT_OPEN") ? "This order is no longer open." : m.includes("FORBIDDEN") ? "Only legal reviewers can do this." : "Could not open the review." };
  }
  const s = started as { document_id: string; user_id: string; note: string | null; review_link_id: string | null };
  const admin = supabaseAdmin();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString();
  const lawyerName = `QanoonDraft legal team${staff.name ? ` (${staff.name})` : ""}`.slice(0, 120);

  let linkId = s.review_link_id;
  if (linkId) {
    // Rotate the secret so only this reviewer's newest link works.
    const { data: l } = await admin.from("document_review_links").update({ token_hash: hash(token), expires_at: expires, lawyer_name: lawyerName, lawyer_email: staff.email })
      .eq("id", linkId).is("decided_at", null).is("revoked_at", null).select("id").maybeSingle();
    if (!l) linkId = null;
  }
  if (!linkId) {
    const { data: l, error: e2 } = await admin.from("document_review_links").insert({
      document_id: s.document_id, user_id: s.user_id, token_hash: hash(token), lawyer_name: lawyerName, lawyer_email: staff.email,
      message: s.note, expires_at: expires, paid_review: true, email_sent_at: new Date().toISOString(),
    }).select("id").single();
    if (e2 || !l) return { ok: false, error: "Could not open the review." };
    await admin.from("paid_reviews").update({ review_link_id: l.id }).eq("id", orderId);
  }
  return { ok: true, path: `/lawyer-review/${token}` };
}

/* ------------------------------------------------------------------ */
/* ID documents                                                        */
/* ------------------------------------------------------------------ */

export const ID_MAX_BYTES = 5 * 1024 * 1024;

/** Recognise JPEG, PNG and PDF by their first bytes (not by the name or the browser's claim). */
export function sniffIdFile(bytes: Uint8Array): "jpg" | "png" | "pdf" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf";
  return null;
}

/** Store an uploaded ID image in the private bucket, under the uploader's own folder. */
export async function storeIdFile(userId: string, bytes: Uint8Array): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  if (bytes.length > ID_MAX_BYTES) return { ok: false, error: "That file is larger than 5 MB." };
  const kind = sniffIdFile(bytes);
  if (!kind) return { ok: false, error: "Upload a photo (JPG or PNG) or a PDF scan." };
  const ref = `ids/${userId}/${crypto.randomUUID()}.${kind}`;
  const { error } = await supabaseAdmin().storage.from(env().DOCUMENTS_BUCKET).upload(ref, bytes, {
    contentType: kind === "pdf" ? "application/pdf" : `image/${kind === "jpg" ? "jpeg" : "png"}`, upsert: false,
  });
  return error ? { ok: false, error: "Upload failed. Please try again." } : { ok: true, ref };
}

/**
 * An ID file attached to an order, for its owner or for staff (checked by the caller's RLS read).
 * Returns null when the caller can't see that order's IDs.
 */
export async function readIdFile(userDb: SupabaseClient, idRow: string, side: "front" | "back") {
  if (!/^[0-9a-f-]{36}$/i.test(idRow)) return null;
  const { data: row } = await userDb.from("paid_review_ids").select("front_path,back_path").eq("id", idRow).maybeSingle();
  const path = side === "front" ? row?.front_path : row?.back_path;
  if (!path) return null;
  const { data } = await supabaseAdmin().storage.from(env().DOCUMENTS_BUCKET).download(path);
  if (!data) return null;
  const ext = path.split(".").pop();
  return { bytes: new Uint8Array(await data.arrayBuffer()), type: ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg" };
}

/** Daily clean-up: ID copies are deleted 30 days after an order is finished. */
export async function purgeOldIdFiles(): Promise<number> {
  const admin = supabaseAdmin();
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: orders } = await admin.from("paid_reviews").select("id")
    .in("status", ["delivered", "completed", "refunded", "cancelled"]).lt("updated_at", cutoff);
  const ids = (orders ?? []).map((o) => o.id as string);
  if (!ids.length) return 0;
  const { data: rows } = await admin.from("paid_review_ids").select("id,front_path,back_path").in("order_id", ids);
  const paths = (rows ?? []).flatMap((r) => [r.front_path, r.back_path].filter(Boolean) as string[]);
  if (paths.length) await admin.storage.from(env().DOCUMENTS_BUCKET).remove(paths);
  if (rows?.length) await admin.from("paid_review_ids").delete().in("id", rows.map((r) => r.id));
  return paths.length;
}
