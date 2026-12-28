"use client";

import { createContext, useContext, useMemo, useState } from "react";
import {
  ALL_DEPARTMENTS,
  canWriteIn,
  DEPARTMENT_COOKIE,
  resolveScope,
  type Access,
} from "@/lib/permissions";

interface DepartmentContextValue {
  access: Access;
  /** Selected department id, or ALL_DEPARTMENTS. */
  scope: string;
  setScope: (scope: string) => void;
  /** Departments whose records are shown. */
  departmentIds: string[];
  /** Existing records may be changed. */
  canWrite: boolean;
  /** Why nothing new can be created, or null if it can. */
  createBlockedReason: string | null;
  /** Department for new records. Throws if none is selected. */
  getTargetDepartment: () => string;
  /** Name to show next to a record, or null while only one department is open. */
  getDepartmentLabel: (departmentId: string) => string | null;
}

const DepartmentContext = createContext<DepartmentContextValue | null>(null);

export function DepartmentProvider({
  access,
  initialScope,
  children,
}: {
  access: Access;
  initialScope: string | undefined;
  children: React.ReactNode;
}) {
  const [stored, setStored] = useState(initialScope);
  // Resolved on every render: access can change when the layout is refreshed.
  const scope = resolveScope(access, stored);

  const value = useMemo<DepartmentContextValue>(() => {
    const isAll = scope === ALL_DEPARTMENTS;
    const canWrite = canWriteIn(access, scope);
    const createBlockedReason = !canWrite
      ? "Nur Lesezugriff"
      : isAll
        ? "Bitte zuerst eine Abteilung wählen"
        : null;
    return {
      access,
      scope,
      setScope: (next) => {
        document.cookie = `${DEPARTMENT_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        setStored(next);
      },
      departmentIds: isAll ? access.departments.map((d) => d.id) : [scope],
      canWrite,
      createBlockedReason,
      getTargetDepartment: () => {
        if (createBlockedReason !== null) throw new Error(createBlockedReason);
        return scope;
      },
      getDepartmentLabel: (id) =>
        isAll ? (access.departments.find((d) => d.id === id)?.name ?? null) : null,
    };
  }, [access, scope]);

  return (
    <DepartmentContext.Provider value={value}>
      {children}
    </DepartmentContext.Provider>
  );
}

export function useDepartment(): DepartmentContextValue {
  const value = useContext(DepartmentContext);
  if (value === null)
    throw new Error("useDepartment must be used inside DepartmentProvider");
  return value;
}
