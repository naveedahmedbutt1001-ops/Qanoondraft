import { requireAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const account = await requireAdmin();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="min-w-0 lg:border-e lg:border-line lg:pe-4"><AdminNav roles={account.roles} /></aside>
      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  );
}
