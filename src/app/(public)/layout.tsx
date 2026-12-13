import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";
import { AnnouncementBar } from "@/components/site/announcement-bar";
import { getSiteSettings, isAnnouncementLive } from "@/lib/settings";

// Re-read price and announcement at most once a minute.
export const revalidate = 60;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { announcement: a } = await getSiteSettings();
  return (
    <>
      {isAnnouncementLive(a) && a.audience !== "signed_in" && <AnnouncementBar a={a} />}
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
