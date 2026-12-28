"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import {
  useTenant,
  useUpdateTenant,
  type TenantDetails,
} from "@/hooks/useTenantAdmin";
import {
  inputClass,
  LoadState,
  panelClass,
  primaryButtonClass,
  showError,
} from "./adminShared";

const fields = [
  { key: "name", label: "Firmenname", className: "sm:col-span-6" },
  { key: "adresse", label: "Adresse", className: "sm:col-span-6" },
  { key: "plz", label: "PLZ", className: "sm:col-span-1" },
  { key: "ort", label: "Ort", className: "sm:col-span-3" },
  { key: "land", label: "Land", className: "sm:col-span-2" },
  { key: "uid_nummer", label: "UID-Nummer", className: "sm:col-span-3" },
] as const;

function TenantForm({ tenant }: { tenant: TenantDetails }) {
  const [values, setValues] = useState(tenant);
  const update = useUpdateTenant();

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = (value: string | null) => value?.trim() || null;
    update.mutate(
      {
        id: tenant.id,
        name: values.name.trim(),
        adresse: clean(values.adresse),
        plz: clean(values.plz),
        ort: clean(values.ort),
        land: clean(values.land),
        uid_nummer: clean(values.uid_nummer),
      },
      {
        onSuccess: () => toast.success("Einstellungen gespeichert"),
        onError: showError("Die Einstellungen konnten nicht gespeichert werden."),
      },
    );
  };

  return (
    <form onSubmit={handleSave} className={`max-w-2xl p-6 ${panelClass}`}>
      <div className="grid gap-4 sm:grid-cols-6">
        {fields.map(({ key, label, className }) => (
          <label key={key} className={className}>
            <span className="mb-1 block text-sm font-medium text-slate-700">
              {label}
            </span>
            <input
              required={key === "name"}
              maxLength={200}
              value={values[key] ?? ""}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, [key]: event.target.value }))
              }
              className={inputClass}
            />
          </label>
        ))}
      </div>
      <button
        disabled={values.name.trim() === "" || update.isPending}
        className={`mt-6 ${primaryButtonClass}`}
      >
        Speichern
      </button>
    </form>
  );
}

export function TenantTab() {
  const { data: tenant, isLoading } = useTenant();
  if (tenant === undefined) return <LoadState isLoading={isLoading} />;
  return <TenantForm tenant={tenant} />;
}
