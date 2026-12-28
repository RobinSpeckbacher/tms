import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccessNotice } from "@/components/layout/AccessNotice";
import { AppShell } from "@/components/layout/AppShell";
import { DepartmentProvider } from "@/components/providers/DepartmentProvider";
import QueryProvider from "@/components/providers/QueryProvider";
import ToastProvider from "@/components/providers/ToastProvider";
import { loadAccess } from "@/lib/access";
import { DEPARTMENT_COOKIE } from "@/lib/permissions";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const result = await loadAccess();

  if (result.status === "signed-out") redirect("/sign-in");
  if (result.status === "not-migrated")
    return (
      <AccessNotice title="Datenbank noch nicht vorbereitet">
        <p>
          Diese Version braucht die Migration data/005_multi_tenant.sql. Bitte
          im SQL-Editor von Supabase ausführen und die Seite neu laden.
        </p>
      </AccessNotice>
    );
  if (result.status === "no-tenant")
    return (
      <AccessNotice title="Noch kein Zugang">
        <p>
          Dein Konto gehört noch zu keiner Firma. Bitte lass dich von eurer
          Administration einladen, und zwar mit der E-Mail-Adresse, mit der du
          angemeldet bist. Lade die Seite danach neu.
        </p>
      </AccessNotice>
    );

  const { access } = result;
  if (access.departments.length === 0 && !access.isAdmin)
    return (
      <AccessNotice title="Keine Abteilung zugewiesen">
        <p>
          Du gehörst zu {access.tenant.name}, hast aber noch keine Abteilung.
          Bitte wende dich an eure Administration.
        </p>
      </AccessNotice>
    );

  const storedScope = (await cookies()).get(DEPARTMENT_COOKIE)?.value;
  return (
    // The key drops cached data if another user signs in.
    <QueryProvider key={access.userId}>
      <DepartmentProvider access={access} initialScope={storedScope}>
        <ToastProvider>
          <AppShell>{children}</AppShell>
        </ToastProvider>
      </DepartmentProvider>
    </QueryProvider>
  );
}
