import { ProsePage } from "@/components/site/prose-page";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy policy" updated="December 2026" draftNotice>
      <p>This policy explains what personal information QanoonDraft collects, why, how it is protected, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details: your name, email address, optional mobile number and language preference. Passwords are stored only as salted hashes by our authentication provider.</li>
        <li>Document information you enter: names, CNIC and passport numbers, addresses, property and financial details, and other facts needed for the documents you create.</li>
        <li>Subscription and payment records: plan, dates, amounts and the payment provider&apos;s transaction references. Card details are entered on the payment provider&apos;s page; we never receive or store card numbers.</li>
        <li>Technical and security logs: sign-in events, IP-derived security signals and actions on your account. Logs mask CNICs and do not contain your document answers.</li>
      </ul>

      <h2>Why we collect it</h2>
      <ul>
        <li>To create, store and let you re-download your documents.</li>
        <li>To manage your account and subscription and to verify payments.</li>
        <li>To keep the service secure, prevent abuse and meet legal obligations.</li>
      </ul>
      <p>We do not sell your information or use your document contents for advertising.</p>

      <h2>How documents are stored</h2>
      <p>The answers you enter are encrypted by the application before they are saved, in addition to encryption of the database and backups at rest. Generated files are kept in private storage and are only served to you through short-lived, authenticated download links. All traffic uses HTTPS.</p>

      <h2>Who can access your documents</h2>
      <p>Only you, through your account. Database rules prevent any other user from reading your documents, drafts or profile. A small number of authorised staff can access account and payment records to provide support; access is logged. Service providers who host the platform (database, storage, email and payment processing) handle data only on our instructions.</p>

      <h2>AI drafting</h2>
      <p>If you choose <b>Draft with AI</b>, the description you type is sent to the AI service we use (for example OpenAI, Anthropic or Google) so it can write the draft, and the draft is stored in your account like any other document. Only include the details the document needs. Our templates and lawyer reviews do not use AI unless you choose this option. AI services process the text under their own business terms and do not receive your account details.</p>

      <h2>Lawyer reviews</h2>
      <p>If you send a document to your lawyer, they receive the draft and a private link by email. Their wording changes, highlights and comments are stored with your document.</p>

      <h2>Deleting your information</h2>
      <p>You can delete individual documents and drafts at any time from your account. To delete your account and all stored documents, contact support; we complete deletion within 30 days. Payment records are kept for the period required by tax and accounting law.</p>

      <h2>How long we keep information</h2>
      <ul>
        <li>Documents and drafts: while your account exists, or until you delete them.</li>
        <li>Deleted documents: removed from active storage immediately and from backups within 35 days.</li>
        <li>Payment records: as required by law.</li>
        <li>Security logs: up to 12 months.</li>
      </ul>

      <h2>Contact</h2>
      <p>Questions or requests about your information: contact us from the Contact page.</p>
    </ProsePage>
  );
}
