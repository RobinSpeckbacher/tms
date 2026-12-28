"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "react-toastify";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import {
  useDeleteInvitation,
  useDepartments,
  useInviteUser,
  useRemoveDepartmentPermission,
  useRemoveTenantUser,
  useSetDepartmentPermission,
  useSetTenantRole,
  useTenantInvitations,
  useTenantUsers,
  type Department,
  type DepartmentPermission,
  type TenantInvitation,
  type TenantRole,
  type TenantUser,
} from "@/hooks/useTenantAdmin";
import {
  inputClass,
  LoadState,
  panelClass,
  primaryButtonClass,
  showError,
  textButtonClass,
} from "./adminShared";
import { DepartmentPermissions } from "./DepartmentPermissions";

const ADMIN_HINT = "Alle Abteilungen, mit Schreibrecht";

function RoleSelect({
  value,
  disabled,
  onChange,
}: {
  value: TenantRole;
  disabled?: boolean;
  onChange: (role: TenantRole) => void;
}) {
  return (
    <select
      aria-label="Rolle"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as TenantRole)}
      className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500"
    >
      <option value="MEMBER">Mitarbeiter:in</option>
      <option value="ADMIN">Admin</option>
    </select>
  );
}

function InviteForm({ departments }: { departments: Department[] }) {
  const invite = useInviteUser();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TenantRole>("MEMBER");
  const [assignments, setAssignments] = useState<DepartmentPermission[]>([]);
  const isIncomplete =
    email.trim() === "" || (role === "MEMBER" && assignments.length === 0);

  const handleInvite = (event: React.FormEvent) => {
    event.preventDefault();
    invite.mutate(
      {
        email,
        tenant_role: role,
        departments: role === "ADMIN" ? [] : assignments,
      },
      {
        onSuccess: ({ emailSent }) => {
          if (emailSent) toast.success("Einladung verschickt");
          else
            toast.warning(
              "Einladung gespeichert, aber die E-Mail ging nicht raus. Die Person kann sich mit dieser Adresse selbst registrieren.",
              { autoClose: 10000 },
            );
          setEmail("");
          setRole("MEMBER");
          setAssignments([]);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <form onSubmit={handleInvite} className={`${panelClass} p-5`}>
      <h2 className="mb-4 text-sm font-semibold text-slate-900">
        Benutzer einladen
      </h2>
      <div className="grid items-start gap-4 md:grid-cols-[1fr_auto_1fr_auto]">
        <input
          type="email"
          required
          aria-label="E-Mail-Adresse"
          placeholder="name@firma.at"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={inputClass}
        />
        <RoleSelect value={role} onChange={setRole} />
        {role === "ADMIN" ? (
          <p className="py-2 text-sm text-slate-500">{ADMIN_HINT}</p>
        ) : (
          <DepartmentPermissions
            departments={departments}
            value={assignments}
            onSet={(next) =>
              setAssignments((prev) => [
                ...prev.filter((a) => a.department_id !== next.department_id),
                next,
              ])
            }
            onRemove={(id) =>
              setAssignments((prev) =>
                prev.filter((a) => a.department_id !== id),
              )
            }
          />
        )}
        <button
          disabled={isIncomplete || invite.isPending}
          className={primaryButtonClass}
        >
          <UserPlus className="h-4 w-4" />
          Einladen
        </button>
      </div>
    </form>
  );
}

function UserRow({
  user,
  departments,
  isSelf,
}: {
  user: TenantUser;
  departments: Department[];
  isSelf: boolean;
}) {
  const setRole = useSetTenantRole();
  const setPermission = useSetDepartmentPermission();
  const removePermission = useRemoveDepartmentPermission();
  const removeUser = useRemoveTenantUser();
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const label = name || user.email || user.id;
  const onError = showError("Die Änderung konnte nicht gespeichert werden.");

  return (
    <tr className="align-top">
      <td className="px-5 py-4">
        <p className="text-sm font-medium text-slate-900">
          {label}
          {isSelf && <span className="font-normal text-slate-500"> (du)</span>}
        </p>
        {name !== "" && <p className="text-sm text-slate-500">{user.email}</p>}
      </td>
      <td className="px-5 py-3">
        <RoleSelect
          value={user.tenant_role}
          disabled={isSelf || setRole.isPending}
          onChange={(role) => {
            if (
              role === "ADMIN" &&
              !window.confirm(
                `${label} zum Admin machen? Admins verwalten alle Abteilungen und Benutzer.`,
              )
            )
              return;
            setRole.mutate({ userId: user.id, role }, { onError });
          }}
        />
      </td>
      <td className="min-w-72 px-5 py-3">
        {user.tenant_role === "ADMIN" ? (
          <p className="py-1.5 text-sm text-slate-500">{ADMIN_HINT}</p>
        ) : (
          <DepartmentPermissions
            departments={departments}
            value={user.assignments}
            disabled={setPermission.isPending || removePermission.isPending}
            onSet={(assignment) =>
              setPermission.mutate(
                { user_id: user.id, ...assignment },
                { onError },
              )
            }
            onRemove={(department_id) =>
              removePermission.mutate(
                { user_id: user.id, department_id },
                { onError },
              )
            }
          />
        )}
      </td>
      <td className="px-5 py-3 text-right">
        {!isSelf && (
          <button
            type="button"
            disabled={removeUser.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `${label} entfernen? Der Zugang zu allen Abteilungen endet sofort.`,
                )
              )
                removeUser.mutate(user.id, { onError });
            }}
            className={`${textButtonClass} hover:bg-red-50 hover:text-red-600`}
          >
            Entfernen
          </button>
        )}
      </td>
    </tr>
  );
}

function InvitationRow({
  invitation,
  departments,
}: {
  invitation: TenantInvitation;
  departments: Department[];
}) {
  const remove = useDeleteInvitation();
  const summary =
    invitation.tenant_role === "ADMIN"
      ? "Admin"
      : invitation.departments
          .map(({ department_id, permission }) => {
            const name = departments.find((d) => d.id === department_id)?.name;
            return `${name ?? "Archivierte Abteilung"} (${permission === "WRITE" ? "Schreiben" : "Lesen"})`;
          })
          .join(", ");

  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">
          {invitation.email}
        </p>
        <p className="text-sm text-slate-500">{summary}</p>
      </div>
      <button
        type="button"
        disabled={remove.isPending}
        onClick={() =>
          remove.mutate(invitation.id, {
            onError: showError("Die Einladung konnte nicht zurückgezogen werden."),
          })
        }
        className={textButtonClass}
      >
        Zurückziehen
      </button>
    </li>
  );
}

export function UsersTab() {
  const { access } = useDepartment();
  const users = useTenantUsers();
  const departments = useDepartments();
  const invitations = useTenantInvitations();

  if (
    users.data === undefined ||
    departments.data === undefined ||
    invitations.data === undefined
  )
    return (
      <LoadState
        isLoading={
          users.isLoading || departments.isLoading || invitations.isLoading
        }
      />
    );
  const active = departments.data.filter((d) => d.archived_at === null);

  return (
    <div className="space-y-6">
      <InviteForm departments={active} />

      {invitations.data.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">
            Offene Einladungen
          </h2>
          <ul className={`divide-y divide-slate-200 ${panelClass}`}>
            {invitations.data.map((invitation) => (
              <InvitationRow
                key={invitation.id}
                invitation={invitation}
                departments={active}
              />
            ))}
          </ul>
        </section>
      )}

      <section className={`overflow-x-auto ${panelClass}`}>
        <table className="min-w-full text-left">
          <thead className="border-b border-slate-200 text-sm text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">Benutzer</th>
              <th className="px-5 py-3 font-medium">Rolle</th>
              <th className="px-5 py-3 font-medium">Abteilungen und Rechte</th>
              <th className="px-5 py-3">
                <span className="sr-only">Aktionen</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.data.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                departments={active}
                isSelf={user.id === access.userId}
              />
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
