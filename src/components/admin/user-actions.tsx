"use client";
import { useActionState } from "react";
import { grantAccessAction, revokeAccessAction, setUserStatusAction, type ActionState } from "@/app/(portal)/admin/users/actions";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody, Input, Label } from "@/components/ui/primitives";

export function UserActions({ userId, status, isSuper, self, hasComplimentary }: {
  userId: string; status: string; isSuper: boolean; self: boolean; hasComplimentary: boolean;
}) {
  const [s1, statusAction, p1] = useActionState<ActionState, FormData>(setUserStatusAction, {});
  const [s2, grantAction, p2] = useActionState<ActionState, FormData>(grantAccessAction, {});
  const [s3, revokeAction, p3] = useActionState<ActionState, FormData>(revokeAccessAction, {});
  return (
    <aside className="space-y-4">
      {!self && (
        <Card><CardBody>
          <h2 className="font-semibold text-navy-900">{status === "active" ? "Suspend account" : "Reactivate account"}</h2>
          <p className="mt-1 text-xs text-muted">{status === "active" ? "A suspended user can view their documents but cannot create new ones." : "Restores normal access."}</p>
          <form action={statusAction} className="mt-3 space-y-3">
            <input type="hidden" name="user" value={userId} />
            <input type="hidden" name="status" value={status === "active" ? "suspended" : "active"} />
            <Input name="reason" placeholder="Reason (recorded in audit log)" required />
            <Button type="submit" variant={status === "active" ? "outline" : "primary"} disabled={p1} className={status === "active" ? "text-red-700" : ""}>
              {status === "active" ? "Suspend" : "Reactivate"}
            </Button>
            <Msg s={s1} />
          </form>
        </CardBody></Card>
      )}
      {isSuper && (
        <Card><CardBody>
          <h2 className="font-semibold text-navy-900">Complimentary access</h2>
          <p className="mt-1 text-xs text-muted">For testers and partners while payments are not live. Recorded separately from paid subscriptions; no payment is created.</p>
          <form action={grantAction} className="mt-3 space-y-3">
            <input type="hidden" name="user" value={userId} />
            <div><Label htmlFor="days">Days</Label><Input id="days" name="days" type="number" min={1} max={366} defaultValue={30} required /></div>
            <Input name="reason" placeholder="Reason, e.g. beta tester" required />
            <Button type="submit" disabled={p2}>{hasComplimentary ? "Extend access" : "Grant access"}</Button>
            <Msg s={s2} />
          </form>
          {hasComplimentary && (
            <form action={revokeAction} className="mt-4 space-y-2 border-t border-line pt-4">
              <input type="hidden" name="user" value={userId} />
              <Input name="reason" placeholder="Reason for revoking" required />
              <Button type="submit" variant="outline" disabled={p3} className="text-red-700">Revoke access</Button>
              <Msg s={s3} />
            </form>
          )}
        </CardBody></Card>
      )}
    </aside>
  );
}

const Msg = ({ s }: { s: ActionState }) =>
  s.error ? <Alert tone="error">{s.error}</Alert> : s.ok ? <Alert tone="success">{s.ok}</Alert> : null;

/** Compact grant/extend control for a row of the users list (super admins only). */
export function GrantAccessInline({ userId, label = "Grant access" }: { userId: string; label?: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(grantAccessAction, {});
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-xs font-medium text-navy-700 underline underline-offset-2 hover:text-navy-900">{label}</summary>
      <form action={action} className="mt-2 flex w-64 flex-col gap-2 rounded-md border border-line bg-white p-3 shadow-sm">
        <input type="hidden" name="user" value={userId} />
        <Label htmlFor={`days-${userId}`}>Days</Label>
        <Input id={`days-${userId}`} name="days" type="number" min={1} max={366} defaultValue={30} required />
        <Input name="reason" placeholder="Reason, e.g. beta tester" required aria-label="Reason" />
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Granting…" : "Grant"}</Button>
        <Msg s={s} />
      </form>
    </details>
  );
}
