import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { ChevronRight, Package, Route as RouteIcon, Search } from "lucide-react";
import { inputClass } from "@/features/admin/adminShared";
import {
  getSavedRouteStatus,
  loadSavedRoute,
  type SavedRoute,
} from "@/lib/routing/savedRoute";
import {
  describePlaces,
  groupByDay,
  matchesSearch,
  type Tour,
} from "@/lib/routing/tours";
import { cn } from "@/utils/cn";
import { formatDate, formatDecimal } from "@/utils/formatters";
import { MapArea } from "./MapArea";
import { PlannerLayout } from "./PlannerLayout";
import { RouteStatusBadge } from "./RouteStatusBadge";

const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function formatDay(day: string): string {
  const difference = dayjs(day).diff(dayjs().startOf("day"), "day");
  const name =
    difference === 0
      ? "Heute"
      : difference === 1
        ? "Morgen"
        : WEEKDAYS[dayjs(day).day()];
  return `${name}, ${formatDate(day)}`;
}

/** Start page of the planner: every truck of the dashboard as a tour. */
export function TourList({
  tenantId,
  tours,
  onOpen,
  onOpenFree,
}: {
  tenantId: string;
  tours: Tour[];
  onOpen: (truckId: string) => void;
  onOpenFree: () => void;
}) {
  const [query, setQuery] = useState("");
  const [showPast, setShowPast] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const today = dayjs().format("YYYY-MM-DD");

  const visible = tours.filter(
    (tour) =>
      (showPast || tour.truck.entladedatum >= today) &&
      matchesSearch(tour, query.trim()),
  );
  const saved = useMemo(() => {
    const entries = tours.flatMap(({ truck }) => {
      const route = loadSavedRoute(tenantId, truck.id);
      return route?.date === truck.ladedatum ? [[truck.id, route] as const] : [];
    });
    return new Map<string, SavedRoute>(entries);
  }, [tenantId, tours]);

  const routes = visible.flatMap(({ truck }) => saved.get(truck.id)?.route ?? []);
  const active = activeId === null ? null : (saved.get(activeId)?.route ?? null);

  return (
    <PlannerLayout
      header={
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold text-slate-900">Touren</h1>
            <button
              type="button"
              onClick={onOpenFree}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RouteIcon className="h-3.5 w-3.5" />
              Freie Route
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Touren durchsuchen"
              placeholder="Kennzeichen, Ort oder Sendung"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={cn(inputClass, "pl-8")}
            />
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showPast}
              onChange={(e) => setShowPast(e.target.checked)}
            />
            Vergangene Touren zeigen
          </label>
        </div>
      }
      map={
        <MapArea
          stops={[]}
          routes={routes}
          route={active}
          tollLines={[]}
          tollPoints={[]}
          fitKey={String(routes.length)}
        />
      }
    >
      {visible.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-600">
          <p className="font-medium text-slate-900">
            {query.trim() === "" ? "Keine anstehenden Touren" : "Nichts gefunden"}
          </p>
          <p className="mt-1">
            {query.trim() === ""
              ? "Lege im Dashboard einen LKW an und ziehe Sendungen darauf. Er erscheint dann hier."
              : "Prüfe die Schreibweise oder blende vergangene Touren ein."}
          </p>
        </div>
      ) : (
        groupByDay(visible).map(([day, dayTours]) => (
          <section key={day}>
            <h2 className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-600">
              {formatDay(day)}
            </h2>
            <ul className="divide-y divide-slate-100">
              {dayTours.map((tour) => (
                <li key={tour.truck.id}>
                  <TourRow
                    tour={tour}
                    saved={saved.get(tour.truck.id) ?? null}
                    onOpen={() => onOpen(tour.truck.id)}
                    onActivate={(isActive) =>
                      setActiveId(isActive ? tour.truck.id : null)
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </PlannerLayout>
  );
}

function TourRow({
  tour: { truck, sendungen },
  saved,
  onOpen,
  onActivate,
}: {
  tour: Tour;
  saved: SavedRoute | null;
  onOpen: () => void;
  onActivate: (isActive: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => onActivate(true)}
      onMouseLeave={() => onActivate(false)}
      onFocus={() => onActivate(true)}
      onBlur={() => onActivate(false)}
      className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-blue-50/60 focus-visible:bg-blue-50 focus-visible:outline-none"
    >
      <span
        className="h-9 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: truck.farbe || "#155dfc" }}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-slate-900">
            {truck.kennzeichen}
          </span>
          <RouteStatusBadge
            status={getSavedRouteStatus(saved, truck.ladedatum, sendungen)}
          />
        </span>
        <span className="mt-0.5 block truncate text-sm text-slate-600">
          {describePlaces(sendungen)}
        </span>
        <span className="mt-1 flex items-center gap-3 text-xs tabular-nums text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Package className="h-3.5 w-3.5" />
            {sendungen.length} {sendungen.length === 1 ? "Sendung" : "Sendungen"}
          </span>
          {saved !== null && (
            <span>{formatDecimal(saved.route.distance / 1000, 0)} km</span>
          )}
          {truck.fahrer && <span className="truncate">{truck.fahrer}</span>}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-blue-600" />
    </button>
  );
}
