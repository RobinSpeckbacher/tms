import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase/server";
import type { Access, Permission } from "@/lib/permissions";

type AccessResult =
  | { status: "ok"; access: Access }
  | { status: "signed-out" }
  | { status: "no-tenant" }
  | { status: "not-migrated" };

interface UserRow {
  tenant_role: "ADMIN" | "MEMBER";
  tenant: { id: string; name: string } | null;
  assignments: {
    permission: Permission;
    department: { id: string; name: string; archived_at: string | null };
  }[];
}

/** Column, table or function unknown: data/005_multi_tenant.sql is missing. */
const NOT_MIGRATED_CODES = ["42703", "42P01", "PGRST200", "PGRST202", "PGRST205"];

async function readUser(userId: string) {
  return (await createAdminClient()
    .from("users")
    .select(
      "tenant_role, tenant:tenants!tenant_id(id, name), assignments:user_departments(permission, department:departments(id, name, archived_at))",
    )
    .eq("id", userId)
    // React answers equal requests of one render from memory, except those with
    // a signal. The second read has to see what provisionUser() changed.
    .abortSignal(new AbortController().signal)
    .maybeSingle()) as unknown as {
    data: UserRow | null;
    error: { code?: string } | null;
  };
}

/** Stores a new user and applies a pending invitation to a verified address. */
async function provisionUser(userId: string) {
  const user = await currentUser();
  if (user === null) return;
  const { error } = await createAdminClient().rpc("provision_user", {
    p_user_id: userId,
    p_email: user.primaryEmailAddress?.emailAddress ?? null,
    p_first_name: user.firstName,
    p_last_name: user.lastName,
    p_avatar_url: user.imageUrl,
    p_verified_emails: user.emailAddresses
      .filter((email) => email.verification?.status === "verified")
      .map((email) => email.emailAddress),
  });
  if (error) throw error;
}

/** Tenant, role and departments of the signed-in user. */
export const loadAccess = cache(async (): Promise<AccessResult> => {
  const { userId } = await auth();
  if (userId === null) return { status: "signed-out" };

  let { data: user, error } = await readUser(userId);
  if (error === null && (user === null || user.tenant === null)) {
    await provisionUser(userId);
    ({ data: user, error } = await readUser(userId));
  }
  if (error !== null) {
    if (NOT_MIGRATED_CODES.includes(error.code ?? ""))
      return { status: "not-migrated" };
    throw error;
  }
  if (user === null || user.tenant === null) return { status: "no-tenant" };

  const isAdmin = user.tenant_role === "ADMIN";
  let departments = user.assignments
    .filter(({ department }) => department.archived_at === null)
    .map(({ permission, department: { id, name } }) => ({ id, name, permission }));

  if (isAdmin) {
    const { data, error: departmentsError } = await createAdminClient()
      .from("departments")
      .select("id, name")
      .eq("tenant_id", user.tenant.id)
      .is("archived_at", null);
    if (departmentsError) throw departmentsError;
    departments = (data as { id: string; name: string }[]).map((department) => ({
      ...department,
      permission: "WRITE",
    }));
  }

  return {
    status: "ok",
    access: {
      userId,
      tenant: user.tenant,
      isAdmin,
      departments: departments.sort((a, b) => a.name.localeCompare(b.name, "de")),
    },
  };
});

/**
 * Guard for route handlers: the caller's access, or the response to send.
 * `allow` decides whether the caller may do this; if not, the answer is 403.
 */
export async function authorize(
  allow: (access: Access) => boolean = () => true,
): Promise<{ access: Access } | { response: Response }> {
  const result = await loadAccess();
  if (result.status === "signed-out")
    return {
      response: Response.json({ error: "Bitte neu anmelden." }, { status: 401 }),
    };
  if (result.status !== "ok" || !allow(result.access))
    return {
      response: Response.json(
        { error: "Dafür fehlt dir die Berechtigung." },
        { status: 403 },
      ),
    };
  return { access: result.access };
}
