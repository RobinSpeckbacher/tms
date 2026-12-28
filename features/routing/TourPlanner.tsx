import { useMemo, useState } from "react";
import dayjs from "dayjs";
import Link from "next/link";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  useMutation,
  useQueries,
} from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Loader2, Plus, Save, Shuffle } from "lucide-react";
import { toast } from "react-toastify";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import {
  inputClass,
  primaryButtonClass,
  textButtonClass,
} from "@/features/admin/adminShared";
import type { SendungRow } from "@/hooks/useSendungen";
import { useAssignSendung } from "@/hooks/useTruckSendungen";
import { PROFILE, ROUTING_CONFIG } from "@/lib/routing/config";
import { parseGermanNumber } from "@/lib/routing/costs";
import { addDays } from "@/lib/routing/drivingBans";
import { createRouteLine, projectToLine } from "@/lib/routing/geo";
import { computeLoads } from "@/lib/routing/load";
import { optimizeOrder } from "@/lib/routing/optimize";
import { placePauses, type PlannedBreak } from "@/lib/routing/pauses";
import { getRouteCosts } from "@/lib/routing/plannedRoute";
import type { Tour } from "@/lib/routing/tours";
import {
  loadSavedRoute,
  saveRoute,
  type SavedRoute,
} from "@/lib/routing/savedRoute";
import {
  computeSchedule,
  getLegPauses,
  parseTime,
  type Schedule,
} from "@/lib/routing/schedule";
import {
  buildTourStops,
  createStop,
  getOrderProblem,
  getRole,
  getTourFingerprint,
  insertAtKm,
  insertStop,
  replaceEndpoint,
  reverseStops,
} from "@/lib/routing/stops";
import { estimateToll } from "@/lib/routing/toll";
import { getRate } from "@/lib/routing/tollTariffs";
import type {
  Coord,
  GeocodeHit,
  Parking,
  RouteResult,
  Stop,
  StopType,
} from "@/lib/routing/types";
import { lookupAddress, reverseGeocode } from "@/services/geocodingService";
import { fetchMatrix, fetchRoutes } from "@/services/osrmService";
import { cn } from "@/utils/cn";
import { formatDate, formatDecimal, formatEuro } from "@/utils/formatters";
import { AddStop } from "./AddStop";
import { Alternatives } from "./Alternatives";
import { buildMapStops } from "./buildMapStops";
import { CostSection, type CostFields } from "./CostSection";
import { DayBand } from "./DayBand";
import { FreeRouteForm } from "./FreeRouteForm";
import { setHighlightedStop } from "./highlight";
import { HintsTab } from "./HintsTab";
import { type BreakActions, LegRow } from "./LegRow";
import { MapArea } from "./MapArea";
import { OptimizeDialog, type OrderProposal } from "./OptimizeDialog";
import { PlannerLayout } from "./PlannerLayout";
import {
  RouteErrorMessage,
  ScheduleWarnings,
  TripSummary,
} from "./plannerParts";
import type { MapFocus } from "./RoutingMap";
import { ShipmentsTab } from "./ShipmentsTab";
import { StatusMessage } from "./StatusMessage";
import { StopItem, type StopLookup } from "./StopItem";
import { useRoute } from "./useRoute";
import { useRouteInsights } from "./useRouteInsights";

interface TourPlannerProps {
  tenantId: string;
  /** null for a route without a truck */
  tour: Tour | null;
  date: string;
  onDateChange?: (date: string) => void;
  ignoreSaved: boolean;
  /** Shipments that are not on a truck yet. */
  openSendungen: SendungRow[];
  onRebuild: () => void;
  onBack: () => void;
}

type Tab = "route" | "stops" | "shipments" | "hints" | "costs";
const NO_SENDUNGEN: SendungRow[] = [];
const NO_PAUSES: { parking: Parking; km: number }[] = [];

const toInput = (value: number | null | undefined) =>
  value == null ? "" : String(value).replace(".", ",");

export function TourPlanner({
  tenantId,
  tour,
  date,
  onDateChange,
  ignoreSaved,
  openSendungen,
  onRebuild,
  onBack,
}: TourPlannerProps) {
  const truck = tour?.truck ?? null;
  const sendungen = tour?.sendungen ?? NO_SENDUNGEN;
  const { canWrite } = useDepartment();
  const [saved, setSaved] = useState(() => {
    if (truck === null || ignoreSaved) return null;
    const route = loadSavedRoute(tenantId, truck.id);
    return route?.date === date ? route : null;
  });
  const [stops, setStops] = useState<Stop[]>(
    () =>
      saved?.stops ??
      (truck === null ? [] : buildTourStops(truck, sendungen, date)),
  );
  const [excludedIds, setExcludedIds] = useState<string[]>(
    () => saved?.excludedIds ?? [],
  );
  /** Loaded from here, so they are no reason to call the route outdated. */
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>(truck === null ? "route" : "stops");
  const [isAdding, setIsAdding] = useState(false);
  const [startTime, setStartTime] = useState(
    () =>
      saved?.startTime ??
      (truck === null
        ? getNextDeparture()
        : truck.ladezeit?.slice(0, 5) || ROUTING_CONFIG.defaultStartTime),
  );
  const [costFields, setCostFields] = useState<CostFields>(
    () =>
      saved?.costs ?? {
        pricePerKm: toInput(truck?.preis_pro_km),
        fixedCosts: "",
        toll: "",
      },
  );
  /** Parking areas chosen for the breaks of the driver */
  const [pauses, setPauses] = useState<Parking[]>(() => saved?.pauses ?? []);
  const [openBreakKm, setOpenBreakKm] = useState<number | null>(null);
  const [orderProblem, setOrderProblem] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [chosenType, setChosenType] = useState<StopType | null>(null);
  /** Set on the map: the user already sees them, so the view stays. */
  const [mapSetIds, setMapSetIds] = useState<string[]>([]);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [proposal, setProposal] = useState<OrderProposal | null>(null);

  /* ── Positions ─────────────────────────────────────────────────── */
  // Several stops can share an address, each address is looked up once.
  const addresses = new Map(
    stops.flatMap(({ coord, lookup }) =>
      coord === null && lookup !== null
        ? [[JSON.stringify(lookup), lookup] as const]
        : [],
    ),
  );
  const addressKeys = [...addresses.keys()];
  const lookups = useQueries({
    queries: [...addresses.values()].map((address) => ({
      queryKey: ["geocode", address],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        lookupAddress(address, signal),
      staleTime: Infinity,
      retry: false,
    })),
  });
  const getLookup = (stop: Stop) =>
    stop.coord === null && stop.lookup !== null
      ? lookups[addressKeys.indexOf(JSON.stringify(stop.lookup))]
      : null;
  const lookupStates = stops.map((stop): StopLookup | null => {
    const lookup = getLookup(stop);
    if (lookup === null) return null;
    const { data, isError } = lookup;
    if (isError) return { status: "failed" };
    if (data === undefined) return { status: "loading" };
    if (data.length === 0) return { status: "not-found" };
    return getClearHit(stop, data) === null
      ? { status: "choose", hits: data }
      : null;
  });
  // A single clear match is used as it is, everything else is the user's choice.
  const placedStops = stops.map((stop): Stop => {
    const hit = getClearHit(stop, getLookup(stop)?.data ?? []);
    return hit === null
      ? stop
      : { ...stop, coord: hit.coord, isApproximate: hit.precision === "place" };
  });

  /* ── Route ─────────────────────────────────────────────────────── */
  const coords = placedStops.flatMap((stop) => stop.coord ?? []);
  const {
    routes,
    shownRoute,
    route,
    error: routeError,
    isCalculating,
    isSlow,
    calculatedAt,
    selectRoute,
    rememberRoute,
    retry,
  } = useRoute(coords.length === stops.length ? coords : [], saved);

  /* ── Timetable and costs ───────────────────────────────────────── */
  const startMinutes = parseTime(startTime) ?? 0;
  const placedPauses = useMemo(
    () =>
      route === null || pauses.length === 0
        ? NO_PAUSES
        : placePauses(
            createRouteLine(route.geometry, route.distance / 1000),
            pauses,
          ),
    [route, pauses],
  );
  const schedule =
    route === null
      ? null
      : computeSchedule(
          startMinutes,
          placedStops,
          route.legs.map((leg) => leg.duration),
          undefined,
          getLegPauses(
            route.legs,
            placedPauses.map(({ km }) => km),
          ),
        );
  const estimate = useMemo(
    () => (shownRoute === null ? null : estimateToll(shownRoute.roads, date)),
    [shownRoute, date],
  );
  const isInvalid = (value: string) =>
    value.trim() !== "" && parseGermanNumber(value) === null;
  const costs = getRouteCosts(route, estimate, costFields);

  const insights = useRouteInsights({
    routes,
    route,
    stops: placedStops,
    schedule,
    startMinutes,
    date,
    pauses: placedPauses,
    openBreakKm,
  });
  const goods = new Map(sendungen.map((s) => [s.id, s]));
  const loads = truck === null ? null : computeLoads(placedStops, goods);
  const getDayLabel = (day: number) => formatDate(addDays(date, day));

  /* ── Editing ───────────────────────────────────────────────────── */
  const update = (id: string, changes: Partial<Stop>) =>
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, ...changes } : s)));

  /** Applies a new order, or says why it is not possible. */
  const applyOrder = (next: Stop[]) => {
    const problem = getOrderProblem(next);
    setOrderProblem(problem);
    if (problem === null) setStops(next);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over === null || active.id === over.id) return;
    const indexOf = (id: string | number) => stops.findIndex((s) => s.id === id);
    applyOrder(arrayMove(stops, indexOf(active.id), indexOf(over.id)));
  };

  const handleChangeType = (id: string, type: StopType) => {
    const stop = stops.find((s) => s.id === id)!;
    const serviceMinutes = createStop(type).serviceMinutes;
    applyOrder(
      type === "start" || type === "end"
        ? insertStop(
            stops.filter((s) => s.id !== id),
            { ...stop, type, serviceMinutes },
          )
        : stops.map((s) => (s.id === id ? { ...s, type, serviceMinutes } : s)),
    );
  };

  const newType = chosenType ?? (truck === null ? "via" : "load");

  const breakActions: BreakActions = {
    isLoading: insights.isParkingLoading,
    openKm: openBreakKm,
    onToggle: ({ km, spots }: PlannedBreak) => {
      const isOpening = openBreakKm !== km && spots.length > 0;
      setOpenBreakKm(isOpening ? km : null);
      if (isOpening)
        setFocus({
          coord: spots[Math.floor(spots.length / 2)].parking.position,
          zoom: 8.5,
        });
    },
    onChoose: (parking) => {
      setPauses([...pauses, parking]);
      setOpenBreakKm(null);
    },
    onRemove: ({ id }) => setPauses(pauses.filter((p) => p.id !== id)),
  };
  const handleSelectPoint = (id: string) => {
    for (const pause of insights.breaks) {
      if (id === `break-${pause.km}`) {
        if (tab !== "hints") setTab("stops");
        breakActions.onToggle(pause);
      }
      const spot = pause.spots.find(({ parking }) => id === `parking-${parking.id}`);
      if (spot !== undefined) breakActions.onChoose(spot.parking);
    }
  };

  /** Takes a shipment into the route or leaves it out; it stays on the truck. */
  const toggleSendung = (sendung: SendungRow, isIncluded: boolean) => {
    setOrderProblem(null);
    setExcludedIds((prev) =>
      isIncluded
        ? prev.filter((id) => id !== sendung.id)
        : [...prev, sendung.id],
    );
    setStops((prev) => {
      const others = prev.filter((s) => s.sendungId !== sendung.id);
      return isIncluded
        ? buildTourStops({}, [sendung], date).reduce(insertStop, others)
        : others;
    });
  };

  const assign = useAssignSendung();
  const handleAssign = (sendung: SendungRow) => {
    if (truck === null) return;
    assign.mutate(
      { truckId: truck.id, sendungId: sendung.id },
      {
        onSuccess: () => {
          setAddedIds((prev) => [...prev, sendung.id]);
          toggleSendung(sendung, true);
          toast.success(`${sendung.referenz} auf ${truck.kennzeichen} geladen`);
        },
        onError: () => toast.error("Die Sendung konnte nicht zugeladen werden."),
      },
    );
  };

  const isFull = () => {
    if (stops.length < ROUTING_CONFIG.maxStops) return false;
    toast.error(`Mehr als ${ROUTING_CONFIG.maxStops} Stopps sind nicht möglich.`);
    return true;
  };
  const toStop = (type: StopType, hit: GeocodeHit) =>
    createStop(type, {
      address: hit.label,
      coord: hit.coord,
      isApproximate: hit.precision === "place",
    });

  const addStop = (hit: GeocodeHit, type = newType) => {
    if (isFull()) return null;
    const stop = toStop(type, hit);
    applyOrder(insertStop(stops, stop));
    setChosenType(null);
    return stop.id;
  };

  const setEndpoint = (type: "start" | "end", hit: GeocodeHit) => {
    const stop = toStop(type, hit);
    applyOrder(replaceEndpoint(stops, stop));
    return stop.id;
  };

  const removeStop = (id: string) => {
    setOrderProblem(null);
    setStops(stops.filter((s) => s.id !== id));
  };

  const loadAddress = async (id: string, coord: Coord) => {
    const point = `Punkt ${formatDecimal(coord.lat, 4)} / ${formatDecimal(coord.lon, 4)}`;
    const address = await reverseGeocode(coord).catch(() => null);
    update(id, { address: address ?? point });
  };

  /** For a place on the map, whose address is looked up afterwards. */
  const setOnMap = (coord: Coord, add: (hit: GeocodeHit) => string | null) => {
    const id = add({
      label: "Adresse wird gesucht…",
      coord,
      precision: "address",
    });
    if (id === null) return;
    setMapSetIds((prev) => [...prev, id]);
    void loadAddress(id, coord);
  };

  const handlePick = (coord: Coord) => {
    setIsPicking(false);
    setOnMap(coord, addStop);
  };

  /** Without a kilometre the leg that passes closest is used. */
  const addVia = (coord: Coord, km?: number) =>
    setOnMap(coord, (hit) => {
      if (route === null) return addStop(hit, "via");
      if (isFull()) return null;
      const stop = toStop("via", hit);
      const line = createRouteLine(route.geometry, route.distance / 1000);
      const at = km ?? projectToLine(line, coord).km;
      applyOrder(insertAtKm(stops, route.legs, at, stop));
      return stop.id;
    });

  const mapMenu = [
    {
      label: "Als Start setzen",
      onSelect: (coord: Coord) =>
        setOnMap(coord, (hit) => setEndpoint("start", hit)),
    },
    { label: "Als Zwischenziel setzen", onSelect: (coord: Coord) => addVia(coord) },
    {
      label: "Als Ziel setzen",
      onSelect: (coord: Coord) => setOnMap(coord, (hit) => setEndpoint("end", hit)),
    },
  ];

  const handleMoveStop = (id: string, coord: Coord) => {
    update(id, {
      coord,
      lookup: null,
      isApproximate: false,
      address: "Adresse wird gesucht…",
    });
    void loadAddress(id, coord);
  };

  /* ── Optimise and save ─────────────────────────────────────────── */
  const optimize = useMutation({
    mutationFn: async (before: RouteResult) => {
      const { durations } = await fetchMatrix(coords);
      const order = optimizeOrder(placedStops, durations, startMinutes);
      if (order.every((stop, i) => stop === i)) return null;
      const next = order.map((i) => placedStops[i]);
      const nextCoords = next.map((s) => s.coord!);
      const [after] = await fetchRoutes(nextCoords, false);
      rememberRoute(nextCoords, after);
      const summarize = (r: RouteResult, order: Stop[]) => ({
        km: r.distance / 1000,
        minutes: r.duration / 60,
        lateMinutes: sumLate(
          computeSchedule(startMinutes, order, r.legs.map((l) => l.duration)),
        ),
      });
      const result: OrderProposal = {
        stops: next,
        before: summarize(before, placedStops),
        after: summarize(after, next),
      };
      // The matrix is an approximation; the real routes have the last word.
      const isBetter =
        result.after.lateMinutes < result.before.lateMinutes ||
        (result.after.lateMinutes === result.before.lateMinutes &&
          result.after.minutes < result.before.minutes - 0.5);
      return isBetter ? result : null;
    },
    onSuccess: (result) => {
      if (result === null) toast.info("Die Reihenfolge ist bereits die beste.");
      else setProposal(result);
    },
    onError: () =>
      toast.error(
        "Die Optimierung hat nicht geklappt. Bitte versuche es in einer Minute erneut.",
      ),
  });

  const fingerprint = getTourFingerprint(sendungen);
  const handleSave = () => {
    if (truck === null || route === null || schedule === null) return;
    const next: SavedRoute = {
      version: 1,
      truckId: truck.id,
      date,
      startTime,
      stops: placedStops,
      route,
      schedule,
      costs: costFields,
      excludedIds,
      pauses,
      profile: PROFILE.id,
      calculatedAt,
      fingerprint,
    };
    try {
      saveRoute(tenantId, next);
      setSaved(next);
      setAddedIds([]);
      toast.success("Route in diesem Browser gespeichert");
    } catch {
      toast.error(
        "Der Speicher des Browsers ist voll. Die Route wurde nicht gespeichert.",
      );
    }
  };
  const isOutdated =
    saved !== null &&
    saved.fingerprint !==
      getTourFingerprint(sendungen.filter((s) => !addedIds.includes(s.id)));
  const isDirty =
    saved === null ||
    JSON.stringify([
      saved.stops,
      saved.startTime,
      saved.costs,
      saved.pauses ?? [],
    ]) !== JSON.stringify([placedStops, startTime, costFields, pauses]);

  /* ── Map data ──────────────────────────────────────────────────── */
  const mapStops = buildMapStops({
    stops: placedStops,
    schedule,
    sendungen,
    loads,
    weather: insights.weather,
    getDayLabel,
  });
  const tollPoints = useMemo(
    () =>
      (estimate?.items ?? []).flatMap(({ section, amount }) => {
        if (section === null || getRate(section.rates, date) === null) return [];
        return [{
          position: section.marker,
          label: `${section.name}: ${formatEuro(amount)}`,
        }];
      }),
    [estimate, date],
  );
  const tollLines = useMemo(() => estimate?.lines ?? [], [estimate]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const numberOf = (id: string | number) =>
    stops.findIndex((s) => s.id === id) + 1;

  const included = sendungen.filter((s) => !excludedIds.includes(s.id)).length;
  const tabs: { id: Tab; label: string }[] = [
    ...(truck === null ? [{ id: "route" as const, label: "Route" }] : []),
    { id: "stops", label: truck === null ? "Zeitplan" : "Ablauf" },
    ...(truck === null
      ? []
      : [
          {
            id: "shipments" as const,
            label: `Sendungen (${included === sendungen.length ? included : `${included}/${sendungen.length}`})`,
          },
        ]),
    { id: "hints", label: "Hinweise" },
    { id: "costs", label: "Kosten" },
  ];
  const lastArrival = schedule?.entries.at(-1)?.arrival;
  // One note is enough if no address could be found exactly.
  const isAllApproximate =
    placedStops.length > 1 && placedStops.every((s) => s.isApproximate);
  const lateCount =
    schedule?.entries.filter((entry) => entry.lateMinutes > 0).length ?? 0;
  const alternatives = routes.length > 1 && route !== null && (
    <Alternatives
      routes={routes}
      shownRoute={shownRoute}
      date={date}
      onSelect={selectRoute}
    />
  );

  return (
    <PlannerLayout
      header={
        <>
          <div className="flex items-start gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Alle Touren"
              title="Alle Touren"
              className="-ml-1.5 rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 text-base font-semibold leading-7 text-slate-900">
                {truck !== null && (
                  <span
                    className="h-4 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: truck.farbe || "#155dfc" }}
                  />
                )}
                <span className="truncate">
                  {truck === null ? "Freie Route" : truck.kennzeichen}
                </span>
              </h1>
              {truck !== null && (
                <p className="truncate text-xs text-slate-500">
                  {[formatDate(date), truck.fahrer, truck.fraechter?.name]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            {onDateChange !== undefined && (
              <input
                type="date"
                aria-label="Tag der Tour"
                value={date}
                onChange={(e) => {
                  if (e.target.value !== "") onDateChange(e.target.value);
                }}
                className={cn(inputClass, "w-36 shrink-0 px-2 py-1")}
              />
            )}
            {truck !== null && (
              <Link
                href={`/dashboard?truck=${truck.id}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50"
              >
                Im Dashboard
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <TripSummary
            startTime={startTime}
            onStartTimeChange={setStartTime}
            arrival={lastArrival === undefined ? null : Math.round(lastArrival)}
            km={route === null ? null : route.distance / 1000}
            schedule={schedule}
            costs={
              costs.total === null ? "offen" : `${formatDecimal(costs.total, 0)} €`
            }
            isCalculating={isCalculating}
            onShowCosts={() => setTab("costs")}
          />
          {insights.trip !== null && (
            <DayBand
              parts={insights.trip.parts}
              bans={insights.plan?.bans ?? []}
            />
          )}
          <div role="tablist" className="mt-3 flex gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "flex flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600",
                  tab === id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                {label}
                {id === "hints" && insights.alerts > 0 && (
                  <span
                    aria-label={`, ${insights.alerts} wichtige`}
                    className="rounded-full bg-amber-200 px-1.5 text-[11px] font-semibold leading-4 tabular-nums text-amber-950"
                  >
                    {insights.alerts}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      }
      footer={
        truck !== null && canWrite ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {saved === null
                ? "Noch nicht gespeichert"
                : isDirty
                  ? "Änderungen nicht gespeichert"
                  : `Gespeichert, berechnet am ${new Date(saved.calculatedAt).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`}
              <br />
              Nur in diesem Browser
            </p>
            <button
              type="button"
              disabled={route === null || (!isDirty && !isOutdated)}
              onClick={handleSave}
              className={primaryButtonClass}
            >
              <Save className="h-4 w-4" />
              Speichern
            </button>
          </div>
        ) : undefined
      }
      map={
        <MapArea
          stops={mapStops}
          routes={routes}
          route={shownRoute}
          tollLines={tollLines}
          tollPoints={tollPoints}
          fitKey={mapStops
            .flatMap((s) => (mapSetIds.includes(s.id) ? [] : [s.id]))
            .sort()
            .join()}
          trip={insights.trip}
          points={insights.points}
          focus={focus}
          onSelectRoute={selectRoute}
          onSelectPoint={handleSelectPoint}
          onPullRoute={addVia}
          menu={mapMenu}
          isMenuOnClick={truck === null}
          isPicking={isPicking}
          onPick={handlePick}
          onMoveStop={handleMoveStop}
        />
      }
    >
      <div className="space-y-4 p-4">
        {isOutdated && (
          <StatusMessage
            tone="warning"
            title="Gespeicherte Route ist veraltet"
            action={{ label: "Aus Sendungen neu aufbauen", onClick: onRebuild }}
          >
            Die Sendungen am LKW haben sich seit dem Speichern geändert.
          </StatusMessage>
        )}
        {routeError !== null && (
          <RouteErrorMessage error={routeError} onRetry={retry} />
        )}
        {isSlow && (
          <StatusMessage tone="info" title="Der Routenserver antwortet langsam">
            Die Berechnung läuft weiter. Du kannst inzwischen weiterarbeiten.
          </StatusMessage>
        )}
        {schedule !== null && (
          <ScheduleWarnings schedule={schedule} lateCount={lateCount} />
        )}

        {orderProblem !== null && (
          <StatusMessage
            tone="error"
            title="Diese Reihenfolge ist nicht möglich"
            action={{
              label: "Verstanden",
              onClick: () => setOrderProblem(null),
            }}
          >
            {orderProblem}
          </StatusMessage>
        )}

        {tab === "route" && (
          <>
            <FreeRouteForm
              stops={placedStops}
              near={coords.at(0) ?? null}
              onSetEndpoint={setEndpoint}
              onSetVia={(id, hit) => {
                if (id === null) addStop(hit, "via");
                else
                  update(id, {
                    address: hit.label,
                    coord: hit.coord,
                    lookup: null,
                    isApproximate: hit.precision === "place",
                  });
              }}
              onRemove={removeStop}
              onReverse={() => applyOrder(reverseStops(stops))}
            />
            {alternatives}
          </>
        )}

        {tab === "stops" && (
          <>
            {stops.length > 2 && (
              <button
                type="button"
                disabled={route === null || optimize.isPending}
                onClick={() => {
                  if (route !== null) optimize.mutate(route);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                {optimize.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Shuffle className="h-3.5 w-3.5" />
                )}
                Reihenfolge optimieren
              </button>
            )}
            {stops.length === 0 && (
              <StatusMessage
                tone="info"
                title="Noch keine Stopps"
                action={
                  truck === null || sendungen.length === 0 && openSendungen.length === 0
                    ? undefined
                    : {
                        label: "Sendungen auswählen",
                        onClick: () => setTab("shipments"),
                      }
                }
              >
                {truck === null
                  ? "Gib im Reiter „Route“ Start und Ziel ein."
                  : "Wähle Sendungen aus oder füge Stopps von Hand hinzu."}
              </StatusMessage>
            )}
            <DndContext
              id="route-stops"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              accessibility={{
                screenReaderInstructions: {
                  draggable:
                    "Mit der Leertaste aufnehmen, mit den Pfeiltasten verschieben, mit der Leertaste ablegen, mit Escape abbrechen.",
                },
                announcements: {
                  onDragStart: ({ active }) =>
                    `Stopp ${numberOf(active.id)} aufgenommen.`,
                  onDragOver: ({ over }) =>
                    over ? `Position ${numberOf(over.id)}.` : undefined,
                  onDragEnd: ({ over }) =>
                    over
                      ? `Auf Position ${numberOf(over.id)} abgelegt.`
                      : undefined,
                  onDragCancel: () => "Verschieben abgebrochen.",
                },
              }}
            >
              <SortableContext
                items={stops.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                <ol>
                  {placedStops.map((stop, i) => (
                    <StopItem
                      key={stop.id}
                      stop={stop}
                      number={i + 1}
                      isLast={i === placedStops.length - 1}
                      leg={
                        <LegRow
                          leg={route?.legs.at(i) ?? null}
                          load={loads?.[i] ?? null}
                          capacity={{
                            kg: truck?.max_gewicht ?? 0,
                            ldm: truck?.lademeter ?? 0,
                          }}
                          breaks={insights.breaks.filter(
                            (pause) => pause.stopIndex === i + 1,
                          )}
                          alerts={insights.legAlerts.get(i + 1) ?? []}
                          actions={breakActions}
                          onShowHints={() => setTab("hints")}
                        />
                      }
                      getDayLabel={getDayLabel}
                      entry={schedule?.entries[i] ?? null}
                      lookup={lookupStates[i]}
                      showApproximate={!isAllApproximate}
                      isOffRoad={
                        routeError?.code === "NoSegment" &&
                        routeError.stopIndex === i
                      }
                      role={getRole(placedStops, i)}
                      onHover={(isHovered) =>
                        setHighlightedStop(isHovered ? stop.id : null)
                      }
                      onChange={(changes) => update(stop.id, changes)}
                      onChangeType={(type) => handleChangeType(stop.id, type)}
                      onRemove={() => removeStop(stop.id)}
                      onRetry={() => void getLookup(stop)?.refetch()}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
            {isAdding ? (
              <AddStop
                type={newType}
                onTypeChange={setChosenType}
                near={coords.at(0) ?? null}
                onAdd={(hit) => addStop(hit)}
                isPicking={isPicking}
                onTogglePicking={() => setIsPicking(!isPicking)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsAdding(true)}
                className={cn(
                  textButtonClass,
                  "inline-flex items-center gap-1.5 text-blue-700",
                )}
              >
                <Plus className="h-4 w-4" />
                Stopp hinzufügen
              </button>
            )}
            {truck !== null && alternatives}
            {isAllApproximate && (
              <p className="text-xs text-amber-700">
                Die Sendungen haben keine Straße. Alle Stopps liegen in der
                Ortsmitte; ziehe die Marker auf der Karte an die richtige Stelle.
              </p>
            )}
            <p className="text-xs text-slate-500">
              Planungshilfe nach VO (EG) 561/2006, keine rechtliche Prüfung.
              Tagesruhezeiten werden nicht eingeplant.
            </p>
          </>
        )}

        {tab === "shipments" && (
          <ShipmentsTab
            loads={loads ?? []}
            capacity={{
              kg: truck?.max_gewicht ?? 0,
              ldm: truck?.lademeter ?? 0,
            }}
            sendungen={sendungen}
            excludedIds={excludedIds}
            onToggle={toggleSendung}
            openSendungen={openSendungen}
            onAssign={canWrite ? handleAssign : null}
            isAssigning={assign.isPending}
          />
        )}

        {tab === "hints" && (
          <HintsTab
            insights={insights}
            breakActions={breakActions}
            stops={placedStops}
            isCalculating={isCalculating}
            isToday={date === dayjs().format("YYYY-MM-DD")}
            pricePerKm={parseGermanNumber(costFields.pricePerKm)}
            onFocus={(coord) => setFocus({ coord })}
            onSelectRoute={selectRoute}
          />
        )}

        {tab === "costs" && (
          <CostSection
            fields={costFields}
            onChange={setCostFields}
            invalid={{
              pricePerKm: isInvalid(costFields.pricePerKm),
              fixedCosts: isInvalid(costFields.fixedCosts),
              toll: isInvalid(costFields.toll),
            }}
            costs={costs}
            estimate={route === null ? null : estimate}
            isTollKnown={route !== null}
          />
        )}
      </div>

      <OptimizeDialog
        proposal={proposal}
        onClose={() => setProposal(null)}
        onApply={(next) => {
          applyOrder(next);
          setProposal(null);
        }}
      />
    </PlannerLayout>
  );
}

/** The match if there is exactly one and it is as precise as the address. */
function getClearHit(stop: Stop, hits: GeocodeHit[]): GeocodeHit | null {
  if (hits.length !== 1) return null;
  const isTooCoarse = hits[0].precision === "place" && stop.lookup?.street !== "";
  return isTooCoarse ? null : hits[0];
}

/** A free route starts now, at the next quarter of an hour. */
function getNextDeparture(): string {
  const now = dayjs();
  const next = now.startOf("hour").add(Math.ceil((now.minute() + 1) / 15) * 15, "minute");
  return next.isSame(now, "day") ? next.format("HH:mm") : "23:45";
}

const sumLate = (schedule: Schedule) =>
  schedule.entries.reduce((sum, entry) => sum + entry.lateMinutes, 0);
