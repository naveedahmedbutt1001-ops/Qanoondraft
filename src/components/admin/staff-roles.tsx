"use client";
import { useActionState, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardBody, Input, Label } from "@/components/ui/primitives";
import type { ActionState } from "@/app/(portal)/admin/users/actions";

const ROLES = {
  legal_reviewer: "Legal reviewer: does paid reviews and template legal review",
  content_admin: "Content admin: categories, documents, templates",
  support: "Support: users and payments (read)",
  super_admin: "Super admin: everything",
} as const;

export function StaffRoles({ userId, roles, action }: {
  userId: string; roles: { role: keyof typeof ROLES; credentials: string | null }[];
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [state, run, pending] = useActionState<ActionState, FormData>(action, {});
  const [role, setRole] = useState<keyof typeof ROLES>("legal_reviewer");
  const held = new Set(roles.map((r) => r.role));
  return (
    <Card><CardBody className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold text-navy-900"><ShieldCheck className="size-4" />Staff roles</h2>
      {roles.length ? (
        <ul className="space-y-2 text-sm">{roles.map((r) => (
          <li key={r.role} className="flex items-center justify-between gap-2">
            <span><Badge tone="gold">{r.role.replace("_", " ")}</Badge>{r.credentials && <span className="ms-2 text-xs text-muted">{r.credentials}</span>}</span>
            <form action={run}><input type="hidden" name="user" value={userId} /><input type="hidden" name="role" value={r.role} /><input type="hidden" name="on" value="0" />
              <button className="text-xs text-red-700 hover:underline" disabled={pending}>Remove</button></form>
          </li>))}</ul>
      ) : <p className="text-sm text-muted">Customer (no staff role).</p>}
      <form action={run} className="space-y-2 border-t border-line pt-3">
        <input type="hidden" name="user" value={userId} /><input type="hidden" name="on" value="1" />
        <Label htmlFor="staff-role">Add a role</Label>
        <select id="staff-role" name="role" value={role} onChange={(e) => setRole(e.target.value as keyof typeof ROLES)}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">
          {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k} disabled={held.has(k as keyof typeof ROLES)}>{v}</option>)}
        </select>
        {role === "legal_reviewer" && (
          <div><Label htmlFor="staff-cred">Credentials</Label>
            <Input id="staff-cred" name="credentials" required minLength={4} maxLength={200} placeholder="e.g. Advocate High Court, Lahore" /></div>
        )}
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.ok}</Alert>}
        <Button type="submit" size="sm" variant="outline" disabled={pending || held.has(role)}>{pending && <Loader2 className="animate-spin" />}Add role</Button>
      </form>
    </CardBody></Card>
  );
}
