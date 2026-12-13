import { ProsePage } from "@/components/site/prose-page";

export const metadata = { title: "About us" };

export default function AboutPage() {
  return (
    <ProsePage title="About QanoonDraft">
      <p>QanoonDraft helps people across Pakistan prepare legal documents in English and Urdu without starting from a blank page: individuals and families, overseas Pakistanis, property agents, small businesses, and lawyers who want a clean first draft.</p>
      <h2>How we build templates</h2>
      <p>Our team drafts every template for Pakistani law and practice, with the Urdu written alongside the English rather than machine-translated. Each one lists the legal provisions it relies on so a lawyer can check them quickly. They are drafting templates: unless you choose a review, no lawyer has checked your particular document.</p>
      <h2>Reviews, attestation and posting</h2>
      <p>You can send any draft to your own lawyer for free, or have one of our lawyers review it. We can also arrange attestation by a notary public or a gazetted officer and post the hard copy, printed on stamp paper, anywhere in Pakistan.</p>
      <h2>What we are not</h2>
      <p>We are not a law firm and we don&apos;t give legal advice on your wider matter. For anything high-stakes or unusual, speak to a lawyer.</p>
    </ProsePage>
  );
}
