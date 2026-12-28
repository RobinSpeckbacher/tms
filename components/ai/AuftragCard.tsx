"use client";

import { useState } from "react";
import { AlertTriangle, Check, FileText } from "lucide-react";
import Button from "@mui/joy/Button";
import Input from "@mui/joy/Input";
import Option from "@mui/joy/Option";
import Select from "@mui/joy/Select";
import { toast } from "react-toastify";
import PlzOrtInput from "@/components/common/PlzOrtInput";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import UnternehmenAutocomplete from "@/components/common/UnternehmenAutocomplete";
import { useCreateSendung } from "@/hooks/useSendungen";
import type { Unternehmen } from "@/hooks/useUnternehmen";
import {
  entwurfToFormValues,
  formValuesToSendung,
  validateAuftrag,
  type AuftragEntwurf,
  type AuftragFormValues,
} from "@/lib/ai/auftragEntwurf";
import type { ChatTools } from "@/lib/ai/tools";
import {
  calculateLoadingMeters,
  packagingUnitOptions,
} from "@/lib/packagingUnits";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-[#57688e]">
        {label}
      </span>
      {children}
    </label>
  );
}

interface AuftragCardProps {
  entwurf: AuftragEntwurf;
  pruefung: ChatTools["auftrag_vorschlagen"]["output"];
  /** A newer draft in the chat corrects this one. */
  isReplaced: boolean;
  /** Reference of the created shipment, once it exists. */
  createdReferenz: string | undefined;
  onCreated: (referenz: string) => void;
}

export function AuftragCard({
  entwurf,
  pruefung,
  isReplaced,
  createdReferenz,
  onCreated,
}: AuftragCardProps) {
  const [values, setValues] = useState(() => entwurfToFormValues(entwurf));
  const [kunde, setKunde] = useState<Unternehmen | null>(pruefung.kunde);
  const [showProblems, setShowProblems] = useState(false);
  const createSendung = useCreateSendung();
  const { access, scope, createBlockedReason } = useDepartment();
  const departmentName = access.departments.find((d) => d.id === scope)?.name;

  if (createdReferenz !== undefined) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
        <Check className="h-4 w-4 shrink-0" />
        <span>
          Auftrag <strong>{createdReferenz}</strong> angelegt: {values.lade_ort}{" "}
          → {values.entlade_ort}
        </span>
      </div>
    );
  }
  if (isReplaced) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
        Entwurf durch einen neueren ersetzt
      </div>
    );
  }

  const set = (changes: Partial<AuftragFormValues>) =>
    setValues((prev) => ({ ...prev, ...changes }));

  const input = (
    key: keyof AuftragFormValues,
    type: "text" | "date" | "time" | "number" = "text",
  ) => (
    <Input
      size="sm"
      type={type}
      value={values[key]}
      onChange={(event) => set({ [key]: event.target.value })}
      slotProps={
        type === "number" ? { input: { min: 0, step: "any" } } : undefined
      }
    />
  );

  const setPackaging = (packungseinheit: string, anzahl: string) =>
    set({
      packungseinheit,
      anzahl,
      lademeter:
        calculateLoadingMeters(packungseinheit, anzahl) || values.lademeter,
    });

  const problems = validateAuftrag(values);

  const handleCreate = () => {
    setShowProblems(true);
    if (problems.length > 0) return;
    const sendung = formValuesToSendung(values, kunde?.id ?? null);
    createSendung.mutate(sendung, {
      onSuccess: () => {
        toast.success("Sendeauftrag erstellt");
        onCreated(sendung.referenz);
      },
      onError: (error) => {
        console.error("Creating shipment from chat failed:", error);
        toast.error("Auftrag konnte nicht angelegt werden");
      },
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-white p-3 shadow-sm">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <FileText className="h-4 w-4 text-blue-600" />
        Auftragsentwurf
      </div>

      <Field label="Referenz *">{input("referenz")}</Field>
      {pruefung.referenz_existiert && (
        <p className="flex gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Zur erkannten Referenz „{entwurf.referenz}“ gibt es schon eine Sendung.
        </p>
      )}

      <div>
        <span className="mb-1 block text-xs font-medium text-[#57688e]">
          Kunde
        </span>
        <UnternehmenAutocomplete rolle="kunde" value={kunde} onChange={setKunde} />
        {kunde === null && entwurf.kunde_name !== null && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-amber-700">
            Im Dokument: „{entwurf.kunde_name}“
            {pruefung.kunden_vorschlaege.map((vorschlag) => (
              <button
                key={vorschlag.id}
                type="button"
                onClick={() => setKunde(vorschlag)}
                className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700 hover:bg-blue-100"
              >
                {vorschlag.name}, {vorschlag.ort}
              </button>
            ))}
          </div>
        )}
      </div>

      {(["lade", "entlade"] as const).map((seite) => (
        <div key={seite} className="space-y-2 rounded-lg bg-slate-50 p-2.5">
          <p className="text-xs font-semibold text-slate-700">
            {seite === "lade" ? "Beladung" : "Entladung"}
          </p>
          <PlzOrtInput
            plz={values[`${seite}_plz`]}
            ort={values[`${seite}_ort`]}
            land={values[`${seite}_land`]}
            onPlzChange={(plz) => set({ [`${seite}_plz`]: plz })}
            onOrtChange={(ort) => set({ [`${seite}_ort`]: ort })}
            onLandChange={(land) => set({ [`${seite}_land`]: land })}
            required
            error={showProblems}
          />
          <Field label="Adresse">{input(`${seite}_adresse`)}</Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Datum *">{input(`${seite}datum`, "date")}</Field>
            <Field label="Uhrzeit">{input(`${seite}zeit`, "time")}</Field>
          </div>
        </div>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <Field label="Packungseinheit">
          <Select
            size="sm"
            value={values.packungseinheit}
            onChange={(_event, value) => {
              if (value !== null) setPackaging(value, values.anzahl);
            }}
          >
            {packagingUnitOptions.map((option) => (
              <Option key={option.value} value={option.value}>
                {option.label}
              </Option>
            ))}
          </Select>
        </Field>
        <Field label="Anzahl">
          <Input
            size="sm"
            type="number"
            value={values.anzahl}
            onChange={(event) =>
              setPackaging(values.packungseinheit, event.target.value)
            }
            slotProps={{ input: { min: 0, step: 1 } }}
          />
        </Field>
        <Field label="Gewicht (kg)">{input("gewicht", "number")}</Field>
        <Field label="Lademeter">{input("lademeter", "number")}</Field>
        <Field label="Verkaufspreis (€)">
          {input("verkaufspreis", "number")}
        </Field>
      </div>

      {entwurf.hinweise.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 py-2 pl-6 pr-3 text-xs text-amber-900">
          {entwurf.hinweise.map((hinweis) => (
            <li key={hinweis}>{hinweis}</li>
          ))}
        </ul>
      )}
      {showProblems && problems.length > 0 && (
        <p role="alert" className="text-xs text-red-600">
          {problems.join(" · ")}
        </p>
      )}

      <p className="text-xs text-[#57688e]">
        {createBlockedReason ?? `Wird in der Abteilung „${departmentName}“ angelegt.`}
      </p>
      <Button
        size="sm"
        fullWidth
        disabled={createBlockedReason !== null}
        loading={createSendung.isPending}
        onClick={handleCreate}
        sx={{ bgcolor: "#155dfc", "&:hover": { bgcolor: "#1250d4" } }}
      >
        Auftrag anlegen
      </Button>
    </div>
  );
}
