import { getAccount } from "@/lib/account";
import { Sidebar } from "@/components/portal/sidebar";
import { Alert } from "@/components/ui/primitives";
import { getSiteSettings, isAnnouncementLive } from "@/lib/settings";
import { AnnouncementBar } from "@/components/site/announcement-bar";
import { supabaseServer } from "@/lib/supabase/server";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [account, settings] = await Promise.all([getAccount(), getSiteSettings()]);
  const a = settings.announcement;
  const { count: unread } = await (await supabaseServer()).from("user_notifications")
    .select("id", { count: "exact", head: true }).eq("user_id", account.user.id).is("read_at", null);
  return (
    <div className="flex min-h-dvh bg-paper">
      <Sidebar name={account.profile?.full_name ?? account.user.email} isAdmin={account.roles.length > 0} unread={unread ?? 0} />
      <div className="flex min-w-0 flex-1 flex-col">
        {isAnnouncementLive(a) && a.audience !== "visitors" && <AnnouncementBar a={a} />}
        {account.suspended && (
          <Alert tone="error" className="m-4 mb-0">Your account is suspended. You can view your documents but cannot create new ones. Contact support for help.</Alert>
        )}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
