import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type AccessPlan = {
  subscription_id: string; plan_id: string; code: string; name: string; scope: "all" | "categories" | "choose"; status: string;
  current_period_end: string; cancel_at_period_end: boolean; provider: string;
  /** Categories picked at checkout ("choose" plans). */
  chosen?: { id: string; name_en: string }[];
};

export type Entitlement = "active" | "canceled_in_period" | "past_due" | "expired" | "none";

/**
 * Everything the portal shell needs, read AS THE USER (RLS applies).
 * Entitlement is derived from the subscription's paid period, mirroring the
 * database's has_active_subscription(); the database remains the final gate.
 */
export const getAccount = cache(async () => {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: sub }, { data: adminRoles }, { data: accessRaw }] = await Promise.all([
    supabase.from("user_profiles").select("full_name,status,preferred_language,disclaimer_accepted_at").eq("id", user.id).single(),
    supabase.from("subscriptions")
      .select("id,status,current_period_start,current_period_end,cancel_at_period_end,provider")
      .eq("user_id", user.id)   // admins can read others' rows via RLS: always scope to self
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("admin_users").select("role").eq("user_id", user.id),
    supabase.rpc("my_access"),
  ]);
  // Plans the user holds and the categories they unlock (see my_access() in 0009).
  const a = (accessRaw ?? {}) as { all?: boolean; categories?: string[]; plans?: AccessPlan[]; ai_limit?: number };
  const access = { all: !!a.all, categories: a.categories ?? [], plans: a.plans ?? [], aiLimit: a.ai_limit ?? 0 };

  const now = Date.now();
  const end = sub?.current_period_end ? Date.parse(sub.current_period_end) : 0;
  let entitlement: Entitlement = "none";
  if (sub && end > now && profile?.status === "active") {
    entitlement = sub.status === "canceled" ? "canceled_in_period" : sub.status === "past_due" ? "past_due" : "active";
  } else if (sub && sub.status !== "pending") {
    entitlement = "expired";
  }

  return {
    user: { id: user.id, email: user.email!, verified: !!user.email_confirmed_at },
    profile,
    subscription: sub,
    entitlement,
    // Can create at least some documents (all-access plan or any category plan).
    canGenerate: accessRaw ? access.all || access.categories.length > 0
      : entitlement === "active" || entitlement === "canceled_in_period" || entitlement === "past_due",
    access,
    /** Does any of the user's plans cover this category? */
    canUseCategory: (categoryId: string | null | undefined) => access.all || (!!categoryId && access.categories.includes(categoryId)),
    roles: (adminRoles ?? []).map((r) => r.role as string),
    suspended: profile?.status === "suspended",
  };
});
