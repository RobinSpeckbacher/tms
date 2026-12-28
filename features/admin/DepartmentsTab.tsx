"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "react-toastify";
import {
  useCreateDepartment,
  useDepartments,
  useUpdateDepartment,
  type Department,
} from "@/hooks/useTenantAdmin";
import {
  inputClass,
  LoadState,
  panelClass,
  primaryButtonClass,
  showError,
  textButtonClass,
} from "./adminShared";

function showSaveError(error: unknown) {
  if ((error as { code?: string }).code === "23505")
    toast.error("Eine Abteilung mit diesem Namen gibt es schon.");
  else showError("Die Abteilung konnte nicht gespeichert werden.")(error);
}

function DepartmentRow({ department }: { department: Department }) {
  const [draft, setDraft] = useState<string | null>(null);
  const update = useUpdateDepartment();
  const isArchived = department.archived_at !== null;

  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    const name = (draft ?? "").trim();
    if (name === "" || name === department.name) return setDraft(null);
    update.mutate(
      { id: department.id, name },
      { onSuccess: () => setDraft(null), onError: showSaveError },
    );
  };

  const toggleArchived = () => {
    if (
      !isArchived &&
      !window.confirm(
        `Abteilung "${department.name}" archivieren? Ihre Daten bleiben erhalten, sind aber für niemanden mehr bearbeitbar. Du kannst sie jederzeit wiederherstellen.`,
      )
    )
      return;
    update.mutate(
      {
        id: department.id,
        archived_at: isArchived ? null : new Date().toISOString(),
      },
      { onError: showSaveError },
    );
  };

  if (draft !== null)
    return (
      <li className="px-5 py-3">
        <form onSubmit={rename} className="flex items-center gap-2">
          <input
            autoFocus
            aria-label="Name der Abteilung"
            maxLength={80}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={inputClass}
          />
          <button disabled={update.isPending} className={primaryButtonClass}>
            Speichern
          </button>
          <button
            type="button"
            onClick={() => setDraft(null)}
            className={textButtonClass}
          >
            Abbrechen
          </button>
        </form>
      </li>
    );

  return (
    <li className="flex items-center gap-2 px-5 py-3">
      <span
        className={`min-w-0 flex-1 truncate text-sm font-medium ${isArchived ? "text-slate-400" : "text-slate-900"}`}
      >
        {department.name}
      </span>
      {!isArchived && (
        <button
          type="button"
          onClick={() => setDraft(department.name)}
          className={textButtonClass}
        >
          Umbenennen
        </button>
      )}
      <button
        type="button"
        disabled={update.isPending}
        onClick={toggleArchived}
        className={textButtonClass}
      >
        {isArchived ? "Wiederherstellen" : "Archivieren"}
      </button>
    </li>
  );
}

export function DepartmentsTab() {
  const { data: departments, isLoading } = useDepartments();
  const create = useCreateDepartment();
  const [name, setName] = useState("");

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    create.mutate(name.trim(), {
      onSuccess: () => {
        toast.success("Abteilung angelegt");
        setName("");
      },
      onError: showSaveError,
    });
  };

  if (departments === undefined) return <LoadState isLoading={isLoading} />;
  const active = departments.filter((d) => d.archived_at === null);
  const archived = departments.filter((d) => d.archived_at !== null);

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="flex max-w-lg gap-2">
        <input
          aria-label="Name der neuen Abteilung"
          placeholder="Neue Abteilung, z. B. Südost-Europa"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
        <button
          disabled={name.trim() === "" || create.isPending}
          className={primaryButtonClass}
        >
          <Plus className="h-4 w-4" />
          Anlegen
        </button>
      </form>

      <section className={panelClass}>
        {active.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            Noch keine Abteilung. Lege oben die erste an, damit Aufträge und LKW
            erfasst werden können.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {active.map((department) => (
              <DepartmentRow key={department.id} department={department} />
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">
            Archiviert
          </h2>
          <ul className={`divide-y divide-slate-200 ${panelClass}`}>
            {archived.map((department) => (
              <DepartmentRow key={department.id} department={department} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
