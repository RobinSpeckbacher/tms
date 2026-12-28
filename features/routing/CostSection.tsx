import { inputClass } from "@/features/admin/adminShared";
import type { RouteCosts } from "@/lib/routing/plannedRoute";
import type { TollEstimate } from "@/lib/routing/toll";
import { TOLL_VEHICLE } from "@/lib/routing/tollTariffs";
import { cn } from "@/utils/cn";
import { formatDecimal, formatEuro } from "@/utils/formatters";

export interface CostFields {
  pricePerKm: string;
  fixedCosts: string;
  /** Overrides the estimate, "" to use it */
  toll: string;
}

const money = (value: number | null) =>
  value === null ? "offen" : formatEuro(value);

export function CostSection({
  fields,
  onChange,
  invalid,
  costs,
  estimate,
  isTollKnown,
}: {
  fields: CostFields;
  onChange: (fields: CostFields) => void;
  invalid: Record<keyof CostFields, boolean>;
  costs: RouteCosts;
  estimate: TollEstimate | null;
  /** A route is there, so a missing estimate means a missing tariff. */
  isTollKnown: boolean;
}) {
  const field = (key: keyof CostFields, label: string, placeholder: string) => (
    <label className="text-xs font-medium text-slate-600">
      {label}
      <input
        inputMode="decimal"
        value={fields[key]}
        placeholder={placeholder}
        aria-invalid={invalid[key]}
        onChange={(e) => onChange({ ...fields, [key]: e.target.value })}
        className={cn(inputClass, "px-2", invalid[key] && "border-red-500")}
      />
    </label>
  );

  const isEstimated = fields.toll.trim() === "" && estimate !== null;
  const items = [
    { label: "Kilometer", amount: costs.distanceCosts, color: "bg-[#155dfc]" },
    {
      label: isEstimated ? "Maut (Schätzung)" : "Maut",
      amount: costs.toll,
      color: "bg-[#eda100]",
    },
    { label: "Fixkosten", amount: costs.fixedCosts, color: "bg-[#7c3aed]" },
  ];
  const sum = items.reduce((total, { amount }) => total + (amount ?? 0), 0);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-slate-500">Gesamtkosten</p>
        <p className="text-2xl font-semibold tabular-nums text-slate-900">
          {money(costs.total)}
        </p>
        {sum > 0 && (
          <div aria-hidden className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded">
            {items.map(({ label, amount, color }) =>
              amount === null || amount === 0 ? null : (
                <span
                  key={label}
                  className={color}
                  style={{ width: `${(amount / sum) * 100}%` }}
                />
              ),
            )}
          </div>
        )}
        <dl className="mt-3 space-y-1.5 text-sm tabular-nums text-slate-700">
          {items.map(({ label, amount, color }) => (
            <div key={label} className="flex items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-sm", color)} />
              <dt className="flex-1">{label}</dt>
              <dd className="font-medium text-slate-900">{money(amount)}</dd>
            </div>
          ))}
        </dl>
        {costs.total === null && sum > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Trage die offenen Werte ein, dann steht hier die Summe.
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {field("pricePerKm", "Preis pro km (€)", "offen")}
        {field("fixedCosts", "Fixkosten (€)", "offen")}
        {field(
          "toll",
          "Maut (€)",
          estimate === null ? "offen" : `ca. ${formatDecimal(estimate.total)}`,
        )}
      </div>
      {Object.values(invalid).some(Boolean) && (
        <p className="text-xs text-red-700">
          Bitte Zahlen im Format 1.234,56 eingeben.
        </p>
      )}
      {estimate !== null && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">
            So setzt sich die Mautschätzung zusammen
          </summary>
          <ul className="mt-2 space-y-1 tabular-nums">
            {estimate.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span>
                  {item.label}, {formatDecimal(item.km, 0)} km
                </span>
                <span>{formatEuro(item.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Für {TOLL_VEHICLE}, Tagtarif, ohne Umsatzsteuer. Die Kilometer
            stammen aus der Karte, die Abrechnung kann abweichen.
          </p>
        </details>
      )}
      {estimate !== null && estimate.missingCountries.length > 0 && (
        <p className="text-xs text-amber-800">
          Die Maut gilt nur für Österreich und Deutschland. Für die übrigen
          Länder auf der Strecke fehlt sie.
        </p>
      )}
      {isTollKnown && estimate === null && (
        <p className="text-xs text-amber-800">
          Für dieses Datum sind keine Mauttarife hinterlegt. Bitte die Maut
          selbst eintragen.
        </p>
      )}
    </div>
  );
}
