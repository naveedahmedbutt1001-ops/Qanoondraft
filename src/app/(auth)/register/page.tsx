"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { registerAction, type FormState } from "../actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";
import { DISCLAIMER } from "@/lib/legal-copy";

export default function RegisterPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Create your account</h1>
      <p className="mt-2 text-sm text-muted">Already registered? <Link href="/login" className="font-medium text-navy-800 underline">Log in</Link></p>
      <form action={action} className="mt-8 space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Field id="full_name" label="Full name" autoComplete="name" error={fe.full_name} />
        <Field id="email" label="Email address" type="email" autoComplete="email" error={fe.email} />
        <Field id="password" label="Password" type="password" autoComplete="new-password" error={fe.password}
          hint="At least 10 characters, with a letter and a number." />
        <div className="rounded-lg border border-line bg-navy-50/60 p-4 text-xs leading-relaxed text-muted">{DISCLAIMER}</div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="accept" className="mt-0.5 size-4 accent-navy-900" aria-invalid={!!fe.accept} />
          <span>I agree to the <Link href="/terms" className="underline">Terms</Link>, the <Link href="/privacy" className="underline">Privacy Policy</Link> and the legal disclaimer above.</span>
        </label>
        {fe.accept && <p className="text-xs text-red-600">{fe.accept}</p>}
        <Button type="submit" className="w-full" size="lg" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Create account
        </Button>
      </form>
    </>
  );
}

function Field({ id, label, error, hint, ...p }: { id: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={!!error} aria-describedby={`${id}-msg`} {...p} />
      <p id={`${id}-msg`} className={`mt-1 text-xs ${error ? "text-red-600" : "text-muted"}`}>{error ?? hint}</p>
    </div>
  );
}
