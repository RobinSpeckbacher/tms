/**
 * Who may see and change what, for the user interface. The database enforces
 * the same rules (data/005_multi_tenant.sql); nothing here is a safeguard.
 */
export type Permission = "READ" | "WRITE";

export interface DepartmentAccess {
  id: string;
  name: string;
  permission: Permission;
}

export interface Access {
  userId: string;
  tenant: { id: string; name: string };
  isAdmin: boolean;
  /** Active departments the user can open. For admins: all, with WRITE. */
  departments: DepartmentAccess[];
}

/** Admins can look at all departments at once. */
export const ALL_DEPARTMENTS = "all";

export const DEPARTMENT_COOKIE = "tms_abteilung";

/** The selected department id or ALL_DEPARTMENTS, if the user may open it. */
export function resolveScope(access: Access, stored: string | undefined): string {
  if (stored === ALL_DEPARTMENTS && access.isAdmin) return ALL_DEPARTMENTS;
  if (access.departments.some((d) => d.id === stored)) return stored as string;
  return access.departments[0]?.id ?? ALL_DEPARTMENTS;
}

/** May existing records in the scope be changed? */
export function canWriteIn(access: Access, scope: string): boolean {
  if (scope === ALL_DEPARTMENTS) return access.isAdmin;
  return access.departments.some(
    (d) => d.id === scope && d.permission === "WRITE",
  );
}

/** Data shared by the whole tenant takes WRITE in at least one department. */
export function canWriteSomewhere(access: Access): boolean {
  return (
    access.isAdmin || access.departments.some((d) => d.permission === "WRITE")
  );
}

/** Supabase and Postgres errors that mean "403 Forbidden". */
export function isForbiddenError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, statusCode } = error as { code?: unknown; statusCode?: unknown };
  return code === "42501" || String(statusCode) === "403";
}
