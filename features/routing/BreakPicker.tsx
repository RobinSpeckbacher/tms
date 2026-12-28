import { ChevronDown, Coffee, X } from "lucide-react";
import type { PlannedBreak } from "@/lib/routing/pauses";
import { formatClock } from "@/lib/routing/schedule";
import type { Parking } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { formatMinutes } from "@/utils/formatters";

/**
 * A break of the driver: either planned at a parking area, or due at the
 * latest at a time, with the parking areas before it to choose from.
 */
export function BreakPicker({
  pause,
  isLoading,
  isOpen,
  onToggle,
  onChoose,
  onRemove,
}: {
  pause: PlannedBreak;
  isLoading: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onChoose: (parking: Parking) => void;
  onRemove: (parking: Parking) => void;
}) {
  const { parking, spots } = pause;
  if (parking !== null)
    return (
      <div className="flex items-center gap-2 rounded-lg bg-sky-50 py-2 pl-2.5 pr-1.5 text-xs">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-700 font-bold text-white">
          P
        </span>
        <p className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-slate-900">
            {parking.name}
          </span>
          <span className="tabular-nums text-slate-600">
            Pause {formatClock(pause.from)} bis {formatClock(pause.to)}
            {parking.truckSpaces !== null &&
              `, ${parking.truckSpaces} LKW-Plätze`}
          </span>
        </p>
        <button
          type="button"
          onClick={() => onRemove(parking)}
          aria-label={`Pause bei ${parking.name} entfernen`}
          title="Anderen Parkplatz wählen"
          className="rounded p-1 text-slate-500 hover:bg-sky-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );

  return (
    <div className="overflow-hidden rounded-lg border border-amber-300 bg-amber-50 text-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-amber-100/60"
      >
        <Coffee className="h-4 w-4 shrink-0 text-amber-700" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold tabular-nums text-slate-900">
            Pause spätestens {formatClock(pause.from)}
          </span>
          <span className="text-slate-600">
            {isLoading
              ? "Parkplätze werden gesucht…"
              : spots.length === 0
                ? "Kein bekannter Parkplatz davor"
                : `Parkplatz wählen, ${spots.length === 1 ? "einer" : spots.length} davor`}
          </span>
        </span>
        {spots.length > 0 && (
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-amber-700 transition-transform",
              isOpen && "rotate-180",
            )}
          />
        )}
      </button>
      {isOpen && spots.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-amber-200 bg-white">
          {spots.map(({ parking: area, reachedAt, minutesEarly }) => (
            <li key={area.id}>
              <button
                type="button"
                onClick={() => onChoose(area)}
                className="flex w-full items-center gap-3 px-2.5 py-2 text-left hover:bg-blue-50"
              >
                <span className="w-9 shrink-0 font-semibold tabular-nums text-slate-900">
                  {formatClock(reachedAt % 1440)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">
                    {area.name}
                  </span>
                  <span className="text-slate-500">
                    {minutesEarly < 1
                      ? "genau rechtzeitig"
                      : `${formatMinutes(minutesEarly)} vor der Frist`}
                  </span>
                </span>
                {area.truckSpaces !== null && (
                  <span className="shrink-0 rounded bg-sky-50 px-1.5 py-0.5 font-semibold tabular-nums text-sky-800">
                    {area.truckSpaces} LKW-Plätze
                  </span>
                )}
              </button>
            </li>
          ))}
          {spots.some(({ parking: area }) => area.truckSpaces === null) && (
            <li className="px-2.5 py-1.5 text-[11px] text-slate-500">
              Ohne Zahl: LKW-Stellplätze nicht bekannt, bitte vorher prüfen.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
