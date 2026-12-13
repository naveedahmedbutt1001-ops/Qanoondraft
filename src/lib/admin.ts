import "server-only";
import { notFound } from "next/navigation";
import { getAccount } from "@/lib/account";

export type AdminRole = "super_admin" | "content_admin" | "legal_reviewer" | "support";

/** Server-side gate for admin pages/actions. Returns 404 (not 403) to avoid revealing admin routes. */
export async function requireAdmin(roles: AdminRole[] = ["super_admin", "content_admin", "legal_reviewer", "support"]) {
  const account = await getAccount();
  if (!account.roles.some((r) => roles.includes(r as AdminRole))) notFound();
  return account;
}
