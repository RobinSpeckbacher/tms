import { useState } from "react";
import { ArrowUpDown, Flag, FlagTriangleRight, Plus, X } from "lucide-react";
import type { Coord, GeocodeHit, Stop } from "@/lib/routing/types";
import { AddressField } from "./AddressField";
import { END_COLOR, START_COLOR, STOP_COLORS } from "./stopColors";

/** Start, places in between and destination, like in a map app. */
export function FreeRouteForm({
  stops,
  near,
  onSetEndpoint,
  onSetVia,
  onRemove,
  onReverse,
}: {
  stops: Stop[];
  near: Coord | null;
  onSetEndpoint: (type: "start" | "end", hit: GeocodeHit) => void;
  /** null adds a new one */
  onSetVia: (id: string | null, hit: GeocodeHit) => void;
  onRemove: (id: string) => void;
  onReverse: () => void;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const start = stops.find((s) => s.type === "start");
  const end = stops.find((s) => s.type === "end");
  const vias = stops.filter((s) => s !== start && s !== end);

  return (
    <div>
      <div className="flex gap-2">
        <ol className="relative min-w-0 flex-1 space-y-2">
          <span
            aria-hidden
            className="absolute bottom-5 left-[13px] top-5 border-l-2 border-dotted border-slate-300"
          />
          <Row
            marker={<FlagTriangleRight className="h-3.5 w-3.5" />}
            color={START_COLOR}
          >
            <AddressField
              label="Start"
              value={start?.address}
              placeholder="Start eingeben"
              near={near}
              autoFocus={stops.length === 0}
              onSelect={(hit) => onSetEndpoint("start", hit)}
              onClear={() => onRemove(start!.id)}
            />
          </Row>
          {vias.map((stop) => (
            <Row
              key={stop.id}
              marker={stops.indexOf(stop) + (start === undefined ? 2 : 1)}
              color={STOP_COLORS[stop.type]}
            >
              <AddressField
                label="Zwischenziel"
                value={stop.address}
                placeholder="Zwischenziel eingeben"
                near={near}
                onSelect={(hit) => onSetVia(stop.id, hit)}
                onClear={() => onRemove(stop.id)}
              />
            </Row>
          ))}
          {isAdding && (
            <Row marker={<Plus className="h-3.5 w-3.5" />} color={STOP_COLORS.via}>
              <AddressField
                label="Neues Zwischenziel"
                placeholder="Zwischenziel eingeben"
                near={near}
                autoFocus
                onSelect={(hit) => {
                  onSetVia(null, hit);
                  setIsAdding(false);
                }}
              />
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                aria-label="Kein weiteres Zwischenziel"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </Row>
          )}
          <Row marker={<Flag className="h-3.5 w-3.5" />} color={END_COLOR}>
            <AddressField
              label="Ziel"
              value={end?.address}
              placeholder="Ziel eingeben"
              near={near}
              onSelect={(hit) => onSetEndpoint("end", hit)}
              onClear={() => onRemove(end!.id)}
            />
          </Row>
        </ol>
        <button
          type="button"
          onClick={onReverse}
          disabled={stops.length === 0}
          aria-label="Richtung umkehren"
          title="Richtung umkehren"
          className="self-center rounded-md border border-slate-300 p-2 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
        >
          <ArrowUpDown className="h-4 w-4" />
        </button>
      </div>
      {!isAdding && (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="ml-9 mt-2 inline-flex items-center gap-1.5 rounded-md py-1 text-sm font-medium text-blue-700 hover:underline"
        >
          <Plus className="h-4 w-4" />
          Zwischenziel hinzufügen
        </button>
      )}
      <p className="ml-9 mt-1 text-xs text-slate-500">
        Oder klick auf die Karte. Die blaue Linie lässt sich an die gewünschte
        Stelle ziehen.
      </p>
    </div>
  );
}

function Row({
  marker,
  color,
  children,
}: {
  marker: React.ReactNode;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-2">
      <span
        className="relative mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ring-4 ring-white"
        style={{ backgroundColor: color }}
      >
        {marker}
      </span>
      {children}
    </li>
  );
}
