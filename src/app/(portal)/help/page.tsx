import { getSiteSettings as getSettings } from "@/lib/settings";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/primitives";
import { DISCLAIMER } from "@/lib/legal-copy";

export const metadata = { title: "Help centre" };

const TOPICS = [
  ["Creating a document", "Choose a document from All Documents, pick its variation and province, then answer each step. You can go back to any step before generating."],
  ["Stamp paper, attestation and registration", "Many documents must be printed on stamp paper, signed before witnesses, attested or notarised, or registered. Each document shows the formalities it usually needs before you generate it. Requirements vary by province and by the value involved, so check locally or with a lawyer."],
  ["Urdu documents", "Urdu versions are maintained separately by our legal translators, not machine-translated. If the Urdu font looks wrong in Word, install Noto Nastaliq Urdu (free) or use the PDF."],
  ["Payments and renewal", "Your card is charged monthly by Safepay. If a renewal fails we retry, and you keep access until your paid period ends. Cancel any time from Subscription."],
];

export default async function HelpPage() {
  const support = (await getSettings()).support_email;
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Help centre</h1>
      {TOPICS.map(([t, b]) => (
        <Card key={t}><CardBody><h2 className="font-semibold text-navy-900">{t}</h2><p className="mt-2 text-sm text-muted">{b}</p></CardBody></Card>
      ))}
      <Card><CardBody>
        <h2 className="font-semibold text-navy-900">Contact support</h2>
        <p className="mt-2 text-sm text-muted">Email <a href={`mailto:${support}`} className="underline">{support}</a>. We can help with the platform, but we can&apos;t give legal advice about your situation.</p>
      </CardBody></Card>
      <p className="text-xs text-muted">{DISCLAIMER} <Link href="/disclaimer" className="underline">Full disclaimer</Link></p>
    </div>
  );
}
