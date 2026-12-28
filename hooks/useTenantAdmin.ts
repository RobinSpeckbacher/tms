import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import type { Permission } from "@/lib/permissions";
import { useSupabase } from "./useSupabase";

/* ── Types ─────────────────────────────────────────────────────────── */
export type TenantRole = "ADMIN" | "MEMBER";

export interface TenantDetails {
  id: string;
  name: string;
  adresse: string | null;
  plz: string | null;
  ort: string | null;
  land: string | null;
  uid_nummer: string | null;
}

export interface Department {
  id: string;
  name: string;
  archived_at: string | null;
}

export interface DepartmentPermission {
  department_id: string;
  permission: Permission;
}

export interface TenantUser {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  tenant_role: TenantRole;
  assignments: DepartmentPermission[];
}

export interface TenantInvitation {
  id: string;
  email: string;
  tenant_role: TenantRole;
  departments: DepartmentPermission[];
}

/* ── Queries (row level security limits them to the own tenant) ─────── */
function useAdminQuery<T>(
  table: string,
  read: (supabase: SupabaseClient) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const getSupabase = useSupabase();
  return useQuery<T>({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await read(await getSupabase());
      if (error != null) throw error;
      return data as T;
    },
  });
}

export const useTenant = () =>
  useAdminQuery<TenantDetails>("tenants", (supabase) =>
    supabase
      .from("tenants")
      .select("id, name, adresse, plz, ort, land, uid_nummer")
      .single(),
  );

export const useDepartments = () =>
  useAdminQuery<Department[]>("departments", (supabase) =>
    supabase.from("departments").select("id, name, archived_at").order("name"),
  );

export const useTenantUsers = () =>
  useAdminQuery<TenantUser[]>("users", (supabase) =>
    supabase
      .from("users")
      .select(
        "id, email, first_name, last_name, tenant_role, assignments:user_departments(department_id, permission)",
      )
      .order("email"),
  );

export const useTenantInvitations = () =>
  useAdminQuery<TenantInvitation[]>("tenant_invitations", (supabase) =>
    supabase
      .from("tenant_invitations")
      .select("id, email, tenant_role, departments")
      .order("email"),
  );

/* ── Mutations ─────────────────────────────────────────────────────── */
function useAdminMutation<Input>(
  table: string,
  write: (
    supabase: SupabaseClient,
    input: Input,
  ) => PromiseLike<{ error: unknown }>,
  options: { refreshAccess?: boolean } = {},
) {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async (input: Input) => {
      const { error } = await write(await getSupabase(), input);
      if (error != null) throw error;
    },
    onSuccess: () => {
      // The layout holds tenant and departments, e.g. for the switcher.
      if (options.refreshAccess === true) router.refresh();
      return queryClient.invalidateQueries({ queryKey: [table] });
    },
  });
}

export const useUpdateTenant = () =>
  useAdminMutation<TenantDetails>(
    "tenants",
    (supabase, { id, ...values }) =>
      supabase.from("tenants").update(values).eq("id", id).select("id").single(),
    { refreshAccess: true },
  );

export const useCreateDepartment = () =>
  useAdminMutation<string>(
    "departments",
    (supabase, name) => supabase.from("departments").insert({ name }),
    { refreshAccess: true },
  );

export const useUpdateDepartment = () =>
  useAdminMutation<{ id: string; name?: string; archived_at?: string | null }>(
    "departments",
    (supabase, { id, ...values }) =>
      supabase
        .from("departments")
        .update(values)
        .eq("id", id)
        .select("id")
        .single(),
    { refreshAccess: true },
  );

export const useSetDepartmentPermission = () =>
  useAdminMutation<DepartmentPermission & { user_id: string }>(
    "users",
    (supabase, assignment) =>
      supabase
        .from("user_departments")
        .upsert(assignment, { onConflict: "user_id,department_id" }),
  );

export const useRemoveDepartmentPermission = () =>
  useAdminMutation<{ user_id: string; department_id: string }>(
    "users",
    (supabase, assignment) =>
      supabase.from("user_departments").delete().match(assignment),
  );

export const useSetTenantRole = () =>
  useAdminMutation<{ userId: string; role: TenantRole }>(
    "users",
    (supabase, { userId, role }) =>
      supabase.rpc("set_tenant_role", { p_user_id: userId, p_role: role }),
  );

export const useRemoveTenantUser = () =>
  useAdminMutation<string>("users", (supabase, userId) =>
    supabase.rpc("remove_tenant_user", { p_user_id: userId }),
  );

export const useDeleteInvitation = () =>
  useAdminMutation<string>("tenant_invitations", (supabase, id) =>
    supabase.from("tenant_invitations").delete().eq("id", id),
  );

/** Through the server, because Clerk sends the e-mail. */
export function useInviteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (invitation: Omit<TenantInvitation, "id">) => {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(invitation),
      });
      const body = (await response.json().catch(() => null)) as {
        emailSent?: boolean;
        error?: string;
      } | null;
      if (!response.ok)
        throw new Error(body?.error ?? "Der Server ist nicht erreichbar.");
      return { emailSent: body?.emailSent === true };
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["tenant_invitations"] }),
  });
}
