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

export async function setStaffRoleAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin(["super_admin"]);
  const p = z.object({
    user: z.string().uuid(),
    role: z.enum(["super_admin", "content_admin", "legal_reviewer", "support"]),
    on: z.enum(["1", "0"]),
    credentials: z.string().trim().max(200).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Choose a role." };
  const r = await rpc("admin_set_staff_role", { p_user: p.data.user, p_role: p.data.role, p_on: p.data.on === "1", p_credentials: p.data.credentials || null });
  revalidatePath(`/admin/users/${p.data.user}`);
  if (r.error) {
    return { error: r.error.includes("CREDENTIALS_REQUIRED") ? "Enter the lawyer's credentials, e.g. “Advocate High Court, Lahore”."
      : r.error.includes("CANNOT_REMOVE_OWN") ? "You can't remove your own super admin role." : r.error };
  }
  return { ok: p.data.on === "1" ? "Role added." : "Role removed." };
}
