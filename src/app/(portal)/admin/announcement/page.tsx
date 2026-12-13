import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { normalizeAnnouncement } from "@/lib/settings";
import { AnnouncementForm } from "@/components/admin/announcement-form";
import { Alert } from "@/components/ui/primitives";

export const metadata = { title: "Admin · Announcement bar" };
export const dynamic = "force-dynamic";

export default async function AnnouncementPage() {
  await requireAdmin(["super_admin"]);
  const { data, error } = await (await supabaseServer()).rpc("admin_get_settings");
  const current = normalizeAnnouncement((data as Record<string, { value: unknown }> | null)?.announcement?.value);
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Announcement bar</h1>
        <p className="mt-1 text-sm text-muted">A coloured strip across the top of the site, for offers, new documents or maintenance notices. Changes appear within a minute.</p>
      </div>
      {error && <Alert tone="error">Could not load settings: {error.message}. Has migration 0007_admin_console.sql been run?</Alert>}
      <AnnouncementForm current={current} />
    </div>
  );
}
