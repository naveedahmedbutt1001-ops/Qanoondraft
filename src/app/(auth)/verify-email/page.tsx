import Link from "next/link";
import { MailCheck } from "lucide-react";

export const metadata = { title: "Verify your email" };

export default function VerifyEmailPage() {
  return (
    <div className="text-center">
      <MailCheck className="mx-auto size-12 text-gold-600" />
      <h1 className="mt-6 font-serif text-3xl text-navy-900">Check your inbox</h1>
      <p className="mt-3 text-sm text-muted">
        We&apos;ve sent a verification link to your email address. Open it to activate your account, then choose your subscription.
      </p>
      <p className="mt-8 text-xs text-muted">Didn&apos;t get it? Check spam, or <Link href="/login" className="underline">log in</Link> to request a new link.</p>
    </div>
  );
}
