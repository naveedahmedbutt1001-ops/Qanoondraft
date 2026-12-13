"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";

export type ActionState = { ok?: string; error?: string };

/** All admin writes go through role-checking SQL functions (they re-check the role). */
async function rpc(fn: string, args: Record<string, unknown>): Promise<ActionState> {
  const { error } = await (await supabaseServer()).rpc(fn, args);
  if (error) return { error: error.message.replace(/^.*?:\s*/, "") || "Action failed" };
  return {};
}

export async function setUserStatusAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin(["super_admin", "support"]);
  const p = z.object({ user: z.string().uuid(), status: z.enum(["active", "suspended"]), reason: z.string().trim().min(3).max(500) })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Give a reason (at least 3 characters)." };
  const r = await rpc("admin_set_user_status", { p_user: p.data.user, p_status: p.data.status, p_reason: p.data.reason });
  revalidatePath(`/admin/users/${p.data.user}`);
  revalidatePath("/admin/users");
  return r.error ? r : { ok: p.data.status === "suspended" ? "Account suspended." : "Account reactivated." };
}

export async function grantAccessAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin(["super_admin"]);
  const p = z.object({ user: z.string().uuid(), days: z.coerce.number().int().min(1).max(366), reason: z.string().trim().min(3).max(500) })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Enter 1–366 days and a reason." };
  const r = await rpc("admin_grant_access", { p_user: p.data.user, p_days: p.data.days, p_reason: p.data.reason });
  revalidatePath(`/admin/users/${p.data.user}`);
  revalidatePath("/admin/users");
  return r.error ? r : { ok: `Granted ${p.data.days} days of access.` };
}

export async function revokeAccessAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin(["super_admin"]);
  const p = z.object({ user: z.string().uuid(), reason: z.string().trim().min(3) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Give a reason." };
  const r = await rpc("admin_revoke_access", { p_user: p.data.user, p_reason: p.data.reason });
  revalidatePath(`/admin/users/${p.data.user}`);
  revalidatePath("/admin/users");
  return r.error ? r : { ok: "Complimentary access revoked." };
}
