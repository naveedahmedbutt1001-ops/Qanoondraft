import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert, Card, CardBody } from "@/components/ui/primitives";
import { SettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "Admin · Settings" };
export const dynamic = "force-dynamic";

export default async function Settings() {
  await requireAdmin(["super_admin"]);
  const { data, error } = await (await supabaseServer()).rpc("admin_get_settings");
  const s = (data ?? {}) as Record<string, { value: unknown }>;
  const num = (k: string, d: number) => (typeof s[k]?.value === "number" ? (s[k].value as number) : d);
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-navy-900">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          General site settings. The price is under <Link href="/admin/pricing" className="underline">Pricing</Link> and the banner under <Link href="/admin/announcement" className="underline">Announcement bar</Link>.
          Payment and email keys are kept in your hosting environment variables, never here.
        </p>
      </div>
      {error && <Alert tone="error">Could not load settings: {error.message}. Has migration 0007_admin_console.sql been run?</Alert>}
      <Card><CardBody>
        <SettingsForm supportEmail={typeof s.support_email?.value === "string" ? (s.support_email.value as string) : "support@example.com"}
          retentionDays={num("draft_retention_days", 180)} ratePerHour={num("generation_rate_per_hour", 20)} />
      </CardBody></Card>
    </div>
  );
}
