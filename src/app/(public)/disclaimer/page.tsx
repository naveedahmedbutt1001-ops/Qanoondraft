import { ProsePage } from "@/components/site/prose-page";
import { DISCLAIMER } from "@/lib/legal-copy";

export const metadata = { title: "Legal disclaimer" };

export default function DisclaimerPage() {
  return (
    <ProsePage title="Legal disclaimer" updated="November 2026" draftNotice>
      <p>{DISCLAIMER}</p>
      <h2>Not legal advice</h2>
      <p>QanoonDraft is not a law firm and does not provide legal advice. Using the platform does not create a lawyer–client relationship.</p>
      <h2>Formalities are your responsibility</h2>
      <p>Many documents only take effect when they are executed correctly — for example on stamp paper of the right value, signed before witnesses, attested, notarised, registered with the Sub-Registrar, or filed in the correct court. Each document lists the formalities it usually needs, but requirements vary by province, by the value involved and over time. Generated documents are not registered, notarised or court-approved by the platform.</p>
      <h2>Templates and review</h2>
      <p>Templates are made available only after review by a qualified Pakistani legal professional, and each records its jurisdiction, review date and version. Laws and practice change; a template reflects the position at its review date.</p>
    </ProsePage>
  );
}
