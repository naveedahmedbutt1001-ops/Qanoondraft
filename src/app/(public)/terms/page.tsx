import Link from "next/link";
import { ProsePage } from "@/components/site/prose-page";
import { getSiteSettings, priceLabel } from "@/lib/settings";

export const metadata = { title: "Terms and conditions" };

export default async function TermsPage() {
  const { plan } = await getSiteSettings();
  return (
    <ProsePage title="Terms and conditions" updated="November 2026" draftNotice>
      <p>These terms govern your use of QanoonDraft. By creating an account you agree to them.</p>
      <h2>The service</h2>
      <p>QanoonDraft provides automated drafting assistance using templates and the information you supply. It does not provide legal advice. Please read the <Link href="/disclaimer" className="underline">legal disclaimer</Link>.</p>
      <h2>Your account</h2>
      <p>Keep your password confidential and give accurate information. You are responsible for the documents you generate and how you use them.</p>
      <h2>Subscription and payment</h2>
      <ul>
        <li>The subscription costs {priceLabel(plan)} per month and renews automatically each month until cancelled.</li>
        <li>Access begins once the payment provider confirms your payment to us.</li>
        <li>You can cancel at any time; access continues until the end of the period you have paid for, and you will not be charged again.</li>
        <li>After your subscription ends you can still view and download documents you created, but you cannot generate new ones.</li>
        <li>We will give notice before any price change takes effect for your subscription.</li>
      </ul>
      <h2>Acceptable use</h2>
      <p>Do not use the service to create documents that are fraudulent, that misrepresent your identity or authority, or that use another person&apos;s details without their consent.</p>
      <h2>Changes and availability</h2>
      <p>Templates may be updated, withdrawn or added as the law and our reviews require. Documents you already generated keep the template version used to create them.</p>
    </ProsePage>
  );
}
