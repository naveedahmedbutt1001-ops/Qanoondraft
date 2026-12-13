import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Badge, Card, CardBody } from "@/components/ui/primitives";
import { formatDate, formatPkr } from "@/lib/utils";
import { UserActions } from "@/components/admin/user-actions";
import { StaffRoles } from "@/components/admin/staff-roles";
import { setStaffRoleAction } from "../actions";

export const dynamic = "force-dynamic";

type Detail = {
  email: string | null;
  email_confirmed: boolean | null;
  profile: { full_name: string; phone: string | null; status: string; created_at: string; disclaimer_accepted_at: string | null };
  subscriptions: { id: string; provider: string; status: string; current_period_start: string | null; current_period_end: string | null; cancel_at_period_end: boolean; created_at: string }[];
  payments: { id: string; amount_minor: number; status: string; provider: string; created_at: string; failure_reason: string | null }[];
  documents: number;
  activity: { action: string; created_at: string }[];
};

/**
 * Account, subscription and payment details. Deliberately does NOT show the
 * contents of users' documents or drafts: support never needs CNICs.
 * Reads through the admin_user_detail RPC as the signed-in admin (role
 * re-checked in SQL), so it does not depend on the service-role key.
 */
export default async function AdminUserDetail({ params }: { params: Promise<{ id: string }> }) {
  const account = await requireAdmin(["super_admin", "support"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await supabaseServer();
  const [{ data, error }, { data: staff }] = await Promise.all([
    db.rpc("admin_user_detail", { p_user: id }),
    db.rpc("admin_staff_roles", { p_user: id }),
  ]);
  if (error) {
    const missing = /admin_user_detail/.test(error.message) && /(not find|does not exist|schema cache)/i.test(error.message);
    return (
      <Alert tone="error">
        {missing
          ? "The database is missing migration 0006_admin_user_detail.sql. Run it in the Supabase SQL editor, then reload this page."
          : `Could not load this user: ${error.message}`}
      </Alert>
    );
  }
  const d = data as Detail | null;
  if (!d?.profile) notFound();
  const { profile, subscriptions: subs, payments: pays, activity: audit, documents: docs } = d;
  const authUser = { user: { email: d.email, email_confirmed_at: d.email_confirmed } };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Card><CardBody>
          <h1 className="font-serif text-2xl text-navy-900">{profile.full_name}</h1>
          <p className="text-sm text-muted">{authUser?.user?.email} · joined {formatDate(profile.created_at)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone={profile.status === "active" ? "success" : "danger"}>{profile.status}</Badge>
            <Badge tone={authUser?.user?.email_confirmed_at ? "success" : "warning"}>{authUser?.user?.email_confirmed_at ? "email verified" : "email unverified"}</Badge>
            <Badge>{docs ?? 0} documents</Badge>
          </div>
        </CardBody></Card>

        <Card><CardBody>
          <h2 className="mb-3 font-semibold text-navy-900">Subscriptions</h2>
          {subs?.length ? (
            <ul className="divide-y divide-line text-sm">{subs.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span><Badge tone={s.provider === "complimentary" ? "gold" : "neutral"}>{s.provider}</Badge> <span className="ms-2">{s.status}</span>{s.cancel_at_period_end && <span className="ms-2 text-xs text-muted">(cancels at period end)</span>}</span>
                <span className="text-muted">{s.current_period_start ? `${formatDate(s.current_period_start)} – ${formatDate(s.current_period_end ?? s.created_at)}` : formatDate(s.created_at)}</span>
              </li>))}</ul>
          ) : <p className="text-sm text-muted">None.</p>}
        </CardBody></Card>

        <Card><CardBody>
          <h2 className="mb-3 font-semibold text-navy-900">Payments</h2>
          {pays?.length ? (
            <ul className="divide-y divide-line text-sm">{pays.map((p) => (
              <li key={p.id} className="flex justify-between py-2"><span>{formatPkr(p.amount_minor)} · {p.provider} · <Badge tone={p.status === "succeeded" ? "success" : "danger"}>{p.status}</Badge></span><span className="text-muted">{formatDate(p.created_at)}</span></li>
            ))}</ul>
          ) : <p className="text-sm text-muted">None.</p>}
        </CardBody></Card>

        <Card><CardBody>
          <h2 className="mb-3 font-semibold text-navy-900">Recent activity</h2>
          <ul className="space-y-1 text-sm">{(audit ?? []).map((a, i) => <li key={i} className="flex justify-between"><code className="text-xs">{a.action}</code><span className="text-muted">{formatDate(a.created_at)}</span></li>)}</ul>
        </CardBody></Card>
      </div>
      <div className="space-y-6">
        <UserActions userId={id} status={profile.status} isSuper={account.roles.includes("super_admin")} self={account.user.id === id}
          hasComplimentary={!!subs?.some((s) => s.provider === "complimentary" && s.status === "active")} />
        {account.roles.includes("super_admin") && (
          <StaffRoles userId={id} roles={(staff ?? []) as { role: "legal_reviewer"; credentials: string | null }[]} action={setStaffRoleAction} />
        )}
      </div>
    </div>
  );
}
