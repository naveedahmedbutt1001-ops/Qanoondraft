import Link from "next/link";
import { revalidatePath } from "next/cache";
import { Bell } from "lucide-react";
import { getAccount } from "@/lib/account";
import { supabaseServer } from "@/lib/supabase/server";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

async function markAllRead() {
  "use server";
  const { user } = await getAccount();
  await (await supabaseServer()).from("user_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
}

export default async function NotificationsPage() {
  const { user } = await getAccount();
  const { data } = await (await supabaseServer()).from("user_notifications")
    .select("id,title,body,link,read_at,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  const unread = (data ?? []).some((n) => !n.read_at);
  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl text-navy-900">Notifications</h1>
        {unread && <form action={markAllRead}><Button variant="outline" size="sm">Mark all as read</Button></form>}
      </div>
      <Card>
        {data?.length ? (
          <ul className="divide-y divide-line">{data.map((n) => (
            <li key={n.id} className={n.read_at ? "" : "bg-gold-100/40"}>
              <Link href={n.link ?? "#"} className="flex gap-3 px-5 py-4 hover:bg-navy-50/50">
                <Bell className={`mt-0.5 size-4 shrink-0 ${n.read_at ? "text-muted" : "text-gold-600"}`} />
                <div className="min-w-0">
                  <p className={`text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</p>
                  {n.body && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted">{new Date(n.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })}</p>
                </div>
              </Link>
            </li>
          ))}</ul>
        ) : <p className="p-10 text-center text-sm text-muted">No notifications yet. You&apos;ll be notified here when your lawyer responds to a review request.</p>}
      </Card>
    </div>
  );
}
