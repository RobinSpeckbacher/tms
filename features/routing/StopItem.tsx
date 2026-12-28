import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, Coffee, GripVertical, Trash2 } from "lucide-react";
import { inputClass } from "@/features/admin/adminShared";
import { formatClock, type ScheduleEntry } from "@/lib/routing/schedule";
import {
  STOP_TYPE_LABELS,
  type GeocodeHit,
  type RouteLeg,
  type Stop,
  type StopType,
} from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { formatDecimal, formatMinutes } from "@/utils/formatters";
import { STOP_COLORS } from "./stopColors";

/** State of the address search while a stop has no position. */
export type StopLookup =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "failed" }
  | { status: "choose"; hits: GeocodeHit[] };

interface StopItemProps {
  stop: Stop;
  number: number;
  isLast: boolean;
  /** Way to the next stop and the breaks on it. */
  nextLeg: RouteLeg | null;
  nextBreak: number;
  /** Date of each day of the tour, "31.12.2026" */
  getDayLabel: (day: number) => string;
  entry: ScheduleEntry | null;
  lookup: StopLookup | null;
  showApproximate: boolean;
  isOffRoad: boolean;
  onChange: (changes: Partial<Stop>) => void;
  onChangeType: (type: StopType) => void;
  onRemove: () => void;
  onRetry: () => void;
}

export function StopItem({
  stop,
  number,
  isLast,
  nextLeg,
  nextBreak,
  getDayLabel,
  entry,
  lookup,
  showApproximate,
  isOffRoad,
  onChange,
  onChangeType,
  onRemove,
  onRetry,
}: StopItemProps) {
  const [isOpen, setIsOpen] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stop.id });
  const isLate = entry !== null && entry.lateMinutes > 0;
  const hasWindow = stop.windowFrom !== "" || stop.windowTo !== "";
  const [place, ...rest] = stop.address.split(", ");

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative bg-white", isDragging && "z-10 rounded-md shadow-lg")}
    >
      {!isLast && (
        <span
          aria-hidden
          className="absolute bottom-0 left-[13px] top-7 w-0.5 bg-slate-200"
        />
      )}
      <div className="group flex items-start gap-3">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Stopp ${number} verschieben`}
          title="Ziehen zum Verschieben"
          className="relative flex h-7 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-xs font-semibold text-white ring-4 ring-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          style={{ backgroundColor: STOP_COLORS[stop.type] }}
        >
          <span className="group-hover:invisible">{number}</span>
          <GripVertical className="invisible absolute h-4 w-4 group-hover:visible" />
        </button>
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-semibold text-slate-900" title={stop.address}>
              {place}
            </p>
            {entry !== null && (
              <p
                className={cn(
                  "shrink-0 text-sm font-semibold tabular-nums",
                  isLate ? "text-red-700" : "text-slate-900",
                )}
              >
                {formatClock(number === 1 ? entry.departure : entry.arrival)}
              </p>
            )}
          </div>
          <div className="flex items-baseline justify-between gap-2 text-xs text-slate-500">
            <p className="truncate">
              {STOP_TYPE_LABELS[stop.type]}
              {stop.sendungRef !== null && ` · ${stop.sendungRef}`}
              {rest.length > 0 && ` · ${rest.join(", ")}`}
            </p>
            {entry !== null && (
              <p className="shrink-0 tabular-nums">
                {number === 1 || stop.type === "end"
                  ? number === 1 ? "Abfahrt" : "Ankunft"
                  : `ab ${formatClock(entry.departure)}`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
            {hasWindow && (
              <span className={isLate ? "font-semibold text-red-700" : "text-slate-500"}>
                {isLate && `${formatMinutes(entry.lateMinutes)} zu spät, `}
                {stop.day > 0 && `${getDayLabel(stop.day)} `}
                {stop.windowFrom !== "" && `ab ${stop.windowFrom} Uhr `}
                {stop.windowTo !== "" && `bis ${stop.windowTo} Uhr`}
              </span>
            )}
            {entry !== null && entry.waitingMinutes > 0 && (
              <span className="text-slate-500">
                {formatMinutes(entry.waitingMinutes)} Wartezeit
              </span>
            )}
            {showApproximate && stop.isApproximate && (
              <span className="text-amber-700">Nur Ortsmitte</span>
            )}
            {isOffRoad && (
              <span className="font-semibold text-red-700">
                Liegt an keiner Straße
              </span>
            )}
          </div>
          <LookupState lookup={lookup} onChange={onChange} onRetry={onRetry} />
        </div>
        <div className="-mr-1 flex shrink-0 pt-0.5">
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            aria-label={`Stopp ${number} bearbeiten`}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="ml-10 mt-2 grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3 text-xs font-medium text-slate-600">
          <label>
            Art
            <select
              value={stop.type}
              disabled={stop.sendungId !== null}
              onChange={(e) => onChangeType(e.target.value as StopType)}
              className={inputClass}
            >
              {Object.entries(STOP_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Standzeit (min)
            <input
              type="number"
              min={0}
              max={1440}
              step={5}
              value={stop.serviceMinutes}
              onChange={(e) =>
                onChange({
                  serviceMinutes: Math.min(1440, Math.max(0, Number(e.target.value))),
                })
              }
              className={inputClass}
            />
          </label>
          <label>
            Frühestens
            <input
              type="time"
              value={stop.windowFrom}
              onChange={(e) => onChange({ windowFrom: e.target.value })}
              className={inputClass}
            />
          </label>
          <label>
            Spätestens
            <input
              type="time"
              value={stop.windowTo}
              onChange={(e) => onChange({ windowTo: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="col-span-2">
            Tag des Zeitfensters
            <select
              value={stop.day}
              onChange={(e) => onChange({ day: Number(e.target.value) })}
              className={inputClass}
            >
              {Array.from({ length: Math.max(7, stop.day + 1) }, (_, day) => (
                <option key={day} value={day}>
                  {getDayLabel(day)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={onRemove}
            className="col-span-2 inline-flex w-fit items-center gap-1.5 rounded-md py-1 text-red-700 hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Stopp entfernen
          </button>
        </div>
      )}

      {!isLast && (
        <p className="ml-10 flex min-h-9 flex-wrap items-center gap-x-3 py-2 text-xs tabular-nums text-slate-500">
          {nextLeg !== null && (
            <span>
              {nextLeg.distance < 100
                ? "Gleicher Ort"
                : `${formatDecimal(nextLeg.distance / 1000, 0)} km · ${formatMinutes(nextLeg.duration / 60)}`}
            </span>
          )}
          {nextBreak > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
              <Coffee className="h-3 w-3" />
              {formatMinutes(nextBreak)} Pause
            </span>
          )}
        </p>
      )}
    </li>
  );
}

function LookupState({
  lookup,
  onChange,
  onRetry,
}: {
  lookup: StopLookup | null;
  onChange: (changes: Partial<Stop>) => void;
  onRetry: () => void;
}) {
  if (lookup === null) return null;
  if (lookup.status === "loading")
    return <p className="mt-1 text-xs text-slate-500">Adresse wird gesucht…</p>;
  if (lookup.status === "not-found")
    return (
      <p className="mt-1 text-xs text-red-700">
        Adresse nicht gefunden. Entferne den Stopp und setze ihn über die Suche
        oder die Karte neu.
      </p>
    );
  if (lookup.status === "failed")
    return (
      <p className="mt-1 text-xs text-red-700">
        Adresssuche nicht erreichbar.{" "}
        <button type="button" onClick={onRetry} className="font-medium underline">
          Erneut suchen
        </button>
      </p>
    );
  return (
    <div className="mt-1.5">
      <p className="text-xs font-medium text-amber-800">
        Adresse nicht eindeutig. Bitte wählen:
      </p>
      <HitList
        hits={lookup.hits}
        onSelect={(hit) =>
          onChange({
            coord: hit.coord,
            address: hit.label,
            isApproximate: hit.precision === "place",
            lookup: null,
          })
        }
      />
    </div>
  );
}

export function HitList({
  hits,
  onSelect,
}: {
  hits: GeocodeHit[];
  onSelect: (hit: GeocodeHit) => void;
}) {
  return (
    <ul className="mt-1 divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
      {hits.map((hit) => (
        <li key={`${hit.coord.lon},${hit.coord.lat}`}>
          <button
            type="button"
            onClick={() => onSelect(hit)}
            className="w-full px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-50"
          >
            {hit.label}
            {hit.precision === "place" && (
              <span className="text-amber-700"> (nur Ort)</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
