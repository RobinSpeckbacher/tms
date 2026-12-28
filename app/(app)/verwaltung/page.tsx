import { redirect } from "next/navigation";
import { AdminView } from "@/features/admin/AdminView";
import { loadAccess } from "@/lib/access";

export const metadata = { title: "Verwaltung – TMS" };

export default async function AdminPage() {
  const result = await loadAccess();
  if (result.status !== "ok" || !result.access.isAdmin) redirect("/dashboard");
  return <AdminView />;
}
