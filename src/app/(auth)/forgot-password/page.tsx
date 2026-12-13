"use client";
import Link from "next/link";
import { useActionState } from "react";
import { resetRequestAction, type FormState } from "../actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(resetRequestAction, {});
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Reset your password</h1>
      <form action={action} className="mt-8 space-y-5">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.message && <Alert tone="success">{state.message}</Alert>}
        <div><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" required /></div>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>Send reset link</Button>
      </form>
      <p className="mt-6 text-sm"><Link href="/login" className="underline">Back to log in</Link></p>
    </>
  );
}
