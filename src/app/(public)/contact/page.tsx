import { getSiteSettings as getSettings } from "@/lib/settings";
import { ProsePage } from "@/components/site/prose-page";

export const metadata = { title: "Contact us" };

export default async function ContactPage() {
  const email = (await getSettings()).support_email;
  return (
    <ProsePage title="Contact us">
      <p>Email <a className="underline" href={`mailto:${email}`}>{email}</a> for help with your account, payments or the platform. We reply within two working days.</p>
      <p>We can&apos;t advise on your specific legal situation; for that, please consult a lawyer.</p>
    </ProsePage>
  );
}
