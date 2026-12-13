import { getAccount } from "@/lib/account";
import { supabaseServer } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/primitives";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

export default async function ProfilePage() {
  const a = await getAccount();
  const { data } = await (await supabaseServer()).from("user_profiles").select("full_name,phone,preferred_language").eq("id", a.user.id).single();
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-serif text-3xl text-navy-900">Settings</h1>
      <Card><CardBody>
        <p className="text-sm text-muted">Signed in as <span className="font-medium text-ink">{a.user.email}</span></p>
        <ProfileForm initial={{ full_name: data?.full_name ?? "", phone: data?.phone ?? "", preferred_language: data?.preferred_language ?? "en" }} />
      </CardBody></Card>
      <Card><CardBody>
        <h2 className="font-semibold text-navy-900">Your data</h2>
        <p className="mt-1 text-sm text-muted">
          You can delete individual documents from My Documents. To delete your whole account and all stored documents, contact support from the Help Centre; deletion is completed within 30 days, except payment records we must keep by law.
        </p>
      </CardBody></Card>
    </div>
  );
}
