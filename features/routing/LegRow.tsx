import { Ban, TriangleAlert } from "lucide-react";
import type { LoadState } from "@/lib/routing/load";
import type { PlannedBreak } from "@/lib/routing/pauses";
import type { Parking, RouteLeg } from "@/lib/routing/types";
import { formatDecimal, formatMinutes } from "@/utils/formatters";
import { BreakPicker } from "./BreakPicker";
import { LoadMeter } from "./LoadMeter";

export interface LegAlert {
  id: string;
  kind: "ban" | "traffic";
  text: string;
}

export interface BreakActions {
  isLoading: boolean;
  openKm: number | null;
  onToggle: (pause: PlannedBreak) => void;
  onChoose: (parking: Parking) => void;
  onRemove: (parking: Parking) => void;
}

/** The way between two stops: distance, load, breaks and what is in the way. */
export function LegRow({
  leg,
  load,
  capacity,
  breaks,
  alerts,
  actions,
  onShowHints,
}: {
  leg: RouteLeg | null;
  /** null for a route without a truck */
  load: LoadState | null;
  capacity: { kg: number; ldm: number };
  breaks: PlannedBreak[];
  alerts: LegAlert[];
  actions: BreakActions;
  onShowHints: () => void;
}) {
  return (
    <div className="ml-10 space-y-2 pb-4 pt-2">
      <p className="flex items-center gap-x-3 text-xs tabular-nums text-slate-500">
        {leg !== null && (
          <span>
            {leg.distance < 100
              ? "Gleicher Ort"
              : `${formatDecimal(leg.distance / 1000, 0)} km, ${formatMinutes(leg.duration / 60)}`}
          </span>
        )}
        {load !== null && load.count === 0 && <span>Leerfahrt</span>}
      </p>
      {load !== null && (load.kg > 0 || load.ldm > 0) && (
        <div className="grid grid-cols-2 gap-4">
          <LoadMeter value={load.kg / 1000} limit={capacity.kg / 1000} unit="t" />
          <LoadMeter value={load.ldm} limit={capacity.ldm} unit="ldm" />
        </div>
      )}
      {alerts.map(({ id, kind, text }) => (
        <button
          key={id}
          type="button"
          onClick={onShowHints}
          className="flex w-full items-start gap-2 rounded-lg bg-red-50 px-2.5 py-2 text-left text-xs font-medium text-red-800 hover:bg-red-100"
        >
          {kind === "ban" ? (
            <Ban className="mt-px h-3.5 w-3.5 shrink-0" />
          ) : (
            <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
          )}
          {text}
        </button>
      ))}
      {breaks.map((pause) => (
        <BreakPicker
          key={pause.km}
          pause={pause}
          isLoading={actions.isLoading}
          isOpen={actions.openKm === pause.km}
          onToggle={() => actions.onToggle(pause)}
          onChoose={actions.onChoose}
          onRemove={actions.onRemove}
        />
      ))}
    </div>
  );
}
