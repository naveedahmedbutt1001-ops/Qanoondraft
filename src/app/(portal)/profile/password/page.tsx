"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody, Input, Label } from "@/components/ui/primitives";

/** Landing page for password-reset links (session already established by /auth/callback). */
export default function NewPasswordPage() {
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pw = String(new FormData(e.currentTarget).get("password") ?? "");
    if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
      setMsg({ tone: "error", text: "Use at least 10 characters, with a letter and a number." });
      return;
    }
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    setMsg(error ? { tone: "error", text: "Could not update your password. The link may have expired." } : { tone: "success", text: "Password updated." });
  }

  return (
    <div className="max-w-md space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Choose a new password</h1>
      <Card><CardBody>
        <form onSubmit={submit} className="space-y-5">
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <div><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" autoComplete="new-password" required /></div>
          <Button type="submit" disabled={busy}>Update password</Button>
        </form>
      </CardBody></Card>
    </div>
  );
}
