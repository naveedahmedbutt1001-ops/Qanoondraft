import { ProsePage } from "@/components/site/prose-page";

export const metadata = { title: "About us" };

export default function AboutPage() {
  return (
    <ProsePage title="About QanoonDraft">
      <p>QanoonDraft helps people across Pakistan — lawyers and their teams, businesses, property professionals and individuals — prepare well-structured legal drafts in English and Urdu without starting from a blank page.</p>
      <h2>How we build templates</h2>
      <p>Every template is written for Pakistani law and practice, records the jurisdiction it applies to, and is reviewed by a qualified Pakistani legal professional before it is published. Urdu versions are prepared and reviewed alongside the English, not machine-translated. Documents that are still in review are shown as &ldquo;Coming soon&rdquo;.</p>
      <h2>What we are not</h2>
      <p>We are not a law firm and we don&apos;t give legal advice. For anything high-stakes or unusual, have a lawyer review your draft.</p>
    </ProsePage>
  );
}
