import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { inputClass } from "@/features/admin/adminShared";
import type { SendungRow } from "@/hooks/useSendungen";
import { cn } from "@/utils/cn";
import type { LoadState } from "@/lib/routing/load";
import { formatDate, formatWeight } from "@/utils/formatters";
import { LoadMeter } from "./LoadMeter";

function ShipmentText({ sendung }: { sendung: SendungRow }) {
  const details = [
    formatDate(sendung.ladedatum),
    sendung.kunde?.name,
    sendung.gewicht === null ? null : formatWeight(sendung.gewicht),
    sendung.lademeter === null ? null : `${sendung.lademeter} ldm`,
  ];
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium text-slate-900">
        {sendung.lade_ort} → {sendung.entlade_ort}
      </span>
      <span className="block truncate text-xs tabular-nums text-slate-500">
        {[sendung.referenz, ...details].filter(Boolean).join(" · ")}
      </span>
    </span>
  );
}

/**
 * Shipments on the truck, as assigned in the dashboard, and the open ones that
 * can be added. Adding assigns them for good, leaving out only affects the route.
 */
export function ShipmentsTab({
  sendungen,
  excludedIds,
  onToggle,
  openSendungen,
  onAssign,
  isAssigning,
  loads,
  capacity,
}: {
  sendungen: SendungRow[];
  excludedIds: string[];
  onToggle: (sendung: SendungRow, isIncluded: boolean) => void;
  openSendungen: SendungRow[];
  /** null without write access */
  onAssign: ((sendung: SendungRow) => void) | null;
  isAssigning: boolean;
  /** On board after each stop */
  loads: LoadState[];
  capacity: { kg: number; ldm: number };
}) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/);
  const matches = openSendungen.filter((s) => {
    const text =
      `${s.referenz} ${s.lade_ort} ${s.entlade_ort} ${s.kunde?.name ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  const peakTons = Math.max(0, ...loads.map((load) => load.kg)) / 1000;
  const peakLdm = Math.max(0, ...loads.map((load) => load.ldm));

  return (
    <div className="space-y-6">
      {(peakTons > 0 || peakLdm > 0) && (
        <section>
          <h2 className="text-sm font-semibold text-slate-900">
            Höchste Auslastung
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-4">
            <LoadMeter value={peakTons} limit={capacity.kg / 1000} unit="t" />
            <LoadMeter value={peakLdm} limit={capacity.ldm} unit="ldm" />
          </div>
          {loads.some((load) => load.isWeightMissing) && (
            <p className="mt-1 text-xs text-amber-800">
              Bei mindestens einer Sendung fehlt das Gewicht.
            </p>
          )}
        </section>
      )}
      <section>
        <h2 className="text-sm font-semibold text-slate-900">Auf diesem LKW</h2>
        {sendungen.length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">
            Noch keine Sendungen zugewiesen.
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-xs text-slate-500">
              Ohne Haken bleibt die Sendung am LKW, fehlt aber in der Route.
            </p>
            <ul className="mt-2 divide-y divide-slate-100">
              {sendungen.map((sendung) => {
                const isIncluded = !excludedIds.includes(sendung.id);
                return (
                  <li key={sendung.id}>
                    <label
                      className={cn(
                        "-mx-2 flex cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 hover:bg-slate-50",
                        !isIncluded && "opacity-60",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isIncluded}
                        onChange={(e) => onToggle(sendung, e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-blue-600"
                      />
                      <ShipmentText sendung={sendung} />
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {onAssign !== null && (
        <section>
          <h2 className="text-sm font-semibold text-slate-900">
            Offene Sendungen zuladen
          </h2>
          {openSendungen.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">
              Es gibt gerade keine offenen Sendungen.
            </p>
          ) : (
            <>
              <p className="mt-0.5 text-xs text-slate-500">
                Wird dem LKW fest zugewiesen, auch im Dashboard.
              </p>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  aria-label="Offene Sendungen durchsuchen"
                  placeholder="Ort, Kunde oder Referenz"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className={cn(inputClass, "pl-8")}
                />
              </div>
              <ul className="mt-1 divide-y divide-slate-100">
                {matches.map((sendung) => (
                  <li key={sendung.id} className="flex items-center gap-3 py-2.5">
                    <ShipmentText sendung={sendung} />
                    <button
                      type="button"
                      disabled={isAssigning}
                      onClick={() => onAssign(sendung)}
                      aria-label={`${sendung.referenz} zuladen`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Zuladen
                    </button>
                  </li>
                ))}
              </ul>
              {matches.length === 0 && (
                <p className="mt-2 text-sm text-slate-500">Nichts gefunden.</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
