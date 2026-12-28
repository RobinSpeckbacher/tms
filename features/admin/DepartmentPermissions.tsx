"use client";

import { X } from "lucide-react";
import type { Department, DepartmentPermission } from "@/hooks/useTenantAdmin";
import type { Permission } from "@/lib/permissions";
import { cn } from "@/utils/cn";

const permissionLabels: Record<Permission, string> = {
  READ: "Lesen",
  WRITE: "Schreiben",
};

interface DepartmentPermissionsProps {
  /** Active departments that can be assigned. */
  departments: Department[];
  value: DepartmentPermission[];
  disabled?: boolean;
  onSet: (assignment: DepartmentPermission) => void;
  onRemove: (departmentId: string) => void;
}

/** Assigned departments, each with a read/write switch, and a way to add more. */
export function DepartmentPermissions({
  departments,
  value,
  disabled,
  onSet,
  onRemove,
}: DepartmentPermissionsProps) {
  const rows = departments.flatMap((department) => {
    const assignment = value.find((v) => v.department_id === department.id);
    return assignment ? [{ department, permission: assignment.permission }] : [];
  });
  const available = departments.filter(
    (d) => !value.some((v) => v.department_id === d.id),
  );

  return (
    <div className="space-y-1.5">
      {rows.map(({ department, permission }) => (
        <div key={department.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm text-slate-800">
            {department.name}
          </span>
          <div
            role="group"
            aria-label={`Recht für ${department.name}`}
            className="flex shrink-0 overflow-hidden rounded-md border border-slate-300"
          >
            {(["READ", "WRITE"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={permission === option}
                disabled={disabled}
                onClick={() => {
                  if (permission !== option)
                    onSet({ department_id: department.id, permission: option });
                }}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium transition-colors",
                  permission === option
                    ? "bg-blue-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {permissionLabels[option]}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={`${department.name} entfernen`}
            disabled={disabled}
            onClick={() => onRemove(department.id)}
            className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      {available.length > 0 && (
        <select
          aria-label="Abteilung hinzufügen"
          value=""
          disabled={disabled}
          onChange={(event) =>
            onSet({ department_id: event.target.value, permission: "READ" })
          }
          className="w-full rounded-md border border-dashed border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-600"
        >
          <option value="" disabled>
            Abteilung hinzufügen…
          </option>
          {available.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
