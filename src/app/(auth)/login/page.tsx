"use client";
import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { loginAction, type FormState } from "../actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

function LoginForm() {
  const next = useSearchParams().get("next") ?? "/dashboard";
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="next" value={next} />
      <div><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
      <div>
        <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label>
          <Link href="/forgot-password" className="mb-1.5 text-xs text-navy-800 underline">Forgot password?</Link></div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Log in</Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Welcome back</h1>
      <p className="mt-2 text-sm text-muted">New here? <Link href="/register" className="font-medium text-navy-800 underline">Create an account</Link></p>
      <Suspense><LoginForm /></Suspense>
    </>
  );
}
