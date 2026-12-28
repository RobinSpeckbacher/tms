import { useMemo, useState } from "react";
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
import { DRIVING_RULES, PROFILE, ROUTING_CONFIG } from "@/lib/routing/config";
import { parseGermanNumber } from "@/lib/routing/costs";
import { optimizeOrder } from "@/lib/routing/optimize";
import { getRouteCosts } from "@/lib/routing/plannedRoute";
import type { Tour } from "@/lib/routing/tours";
import {
  loadSavedRoute,
  saveRoute,
  type SavedRoute,
} from "@/lib/routing/savedRoute";
import {
  computeSchedule,
  formatClock,
  parseTime,
  type Schedule,
} from "@/lib/routing/schedule";
import {
  buildTourStops,
  createStop,
  getOrderProblem,
  getTourFingerprint,
  insertStop,
} from "@/lib/routing/stops";
import { estimateToll } from "@/lib/routing/toll";
import { getRate } from "@/lib/routing/tollTariffs";
import type {
  Coord,
  GeocodeHit,
  RouteResult,
  Stop,
  StopType,
} from "@/lib/routing/types";
import { lookupAddress, reverseGeocode } from "@/services/geocodingService";
import {
  fetchMatrix,
  fetchRoutes,
  RouteRequestError,
} from "@/services/osrmService";
import { cn } from "@/utils/cn";
import {
  formatDate,
  formatDecimal,
  formatEuro,
  formatMinutes,
} from "@/utils/formatters";
import { AddStop } from "./AddStop";
import { CostSection, type CostFields } from "./CostSection";
import { MapArea } from "./MapArea";
import { OptimizeDialog, type OrderProposal } from "./OptimizeDialog";
import { PlannerLayout } from "./PlannerLayout";
import { ShipmentsTab } from "./ShipmentsTab";
import { StatusMessage } from "./StatusMessage";
import { STOP_COLORS } from "./stopColors";
import { StopItem, type StopLookup } from "./StopItem";
import { useRoute } from "./useRoute";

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

type Tab = "stops" | "shipments" | "costs";
const NO_SENDUNGEN: SendungRow[] = [];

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
  const [tab, setTab] = useState<Tab>("stops");
  const [isAdding, setIsAdding] = useState(truck === null);
  const [startTime, setStartTime] = useState(
    () =>
      saved?.startTime ??
      (truck?.ladezeit?.slice(0, 5) || ROUTING_CONFIG.defaultStartTime),
  );
  const [costFields, setCostFields] = useState<CostFields>(
    () =>
      saved?.costs ?? {
        pricePerKm: toInput(truck?.preis_pro_km),
        fixedCosts: "",
        toll: "",
      },
  );
  const [orderProblem, setOrderProblem] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [chosenType, setChosenType] = useState<StopType | null>(null);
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
  const schedule =
    route === null
      ? null
      : computeSchedule(
          startMinutes,
          placedStops,
          route.legs.map((leg) => leg.duration),
        );
  const estimate = useMemo(
    () => (shownRoute === null ? null : estimateToll(shownRoute.roads, date)),
    [shownRoute, date],
  );
  const isInvalid = (value: string) =>
    value.trim() !== "" && parseGermanNumber(value) === null;
  const costs = getRouteCosts(route, estimate, costFields);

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

  const has = (type: StopType) => stops.some((s) => s.type === type);
  const newType =
    chosenType ??
    (truck === null && !has("start")
      ? "start"
      : truck === null && !has("end")
        ? "end"
        : "load");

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

  const addStop = (hit: GeocodeHit) => {
    if (stops.length >= ROUTING_CONFIG.maxStops) {
      toast.error(`Mehr als ${ROUTING_CONFIG.maxStops} Stopps sind nicht möglich.`);
      return null;
    }
    const stop = createStop(newType, {
      address: hit.label,
      coord: hit.coord,
      isApproximate: hit.precision === "place",
    });
    applyOrder(insertStop(stops, stop));
    setChosenType(null);
    return stop.id;
  };

  const loadAddress = async (id: string, coord: Coord) => {
    const point = `Punkt ${formatDecimal(coord.lat, 4)} / ${formatDecimal(coord.lon, 4)}`;
    const address = await reverseGeocode(coord).catch(() => null);
    update(id, { address: address ?? point });
  };

  const handlePick = (coord: Coord) => {
    setIsPicking(false);
    const id = addStop({
      label: "Adresse wird gesucht…",
      coord,
      precision: "address",
    });
    if (id !== null) void loadAddress(id, coord);
  };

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
    JSON.stringify([saved.stops, saved.startTime, saved.costs]) !==
      JSON.stringify([placedStops, startTime, costFields]);

  /* ── Map data ──────────────────────────────────────────────────── */
  const mapStops = placedStops.flatMap((stop) =>
    stop.coord === null
      ? []
      : [{
          id: stop.id,
          label: placedStops
            .flatMap((other, j) =>
              other.coord?.lon === stop.coord?.lon &&
              other.coord?.lat === stop.coord?.lat
                ? [j + 1]
                : [],
            )
            .join("/"),
          coord: stop.coord,
          color: STOP_COLORS[stop.type],
        }],
  );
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
    { id: "stops", label: `Ablauf (${stops.length})` },
    ...(truck === null
      ? []
      : [
          {
            id: "shipments" as const,
            label: `Sendungen (${included === sendungen.length ? included : `${included}/${sendungen.length}`})`,
          },
        ]),
    { id: "costs", label: "Kosten" },
  ];
  const lastArrival = Math.round(schedule?.entries.at(-1)?.arrival ?? 0);
  const lastDay = Math.floor(lastArrival / 1440);
  // One note is enough if no address could be found exactly.
  const isAllApproximate =
    placedStops.length > 1 && placedStops.every((s) => s.isApproximate);
  const lateCount =
    schedule?.entries.filter((entry) => entry.lateMinutes > 0).length ?? 0;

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
          {onDateChange !== undefined && (
            <label className="mt-2 flex items-center gap-2 text-xs font-medium text-slate-600">
              Tag
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value !== "") onDateChange(e.target.value);
                }}
                className={cn(inputClass, "w-40 py-1.5")}
              />
            </label>
          )}
          <KeyFigures
            isCalculating={isCalculating}
            figures={[
              [
                "Strecke",
                route === null
                  ? null
                  : `${formatDecimal(route.distance / 1000, 0)} km`,
              ],
              [
                "Lenkzeit",
                schedule === null ? null : formatHours(schedule.drivingMinutes),
              ],
              [
                "Ankunft",
                schedule === null
                  ? null
                  : formatClock(lastArrival % 1440),
                lastDay === 0
                  ? undefined
                  : `+${lastDay} ${lastDay === 1 ? "Tag" : "Tage"}`,
              ],
              [
                "Kosten",
                route === null
                  ? null
                  : costs.total === null
                    ? "offen"
                    : `${formatDecimal(costs.total, 0)} €`,
              ],
            ]}
          />
          {schedule !== null && <DrivingTimeBar schedule={schedule} />}
          <div role="tablist" className="-mb-4 mt-3 flex gap-5">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "border-b-2 pb-2.5 text-sm font-medium transition-colors",
                  tab === id
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-900",
                )}
              >
                {label}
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
          fitKey={mapStops.map((s) => s.id).sort().join()}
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

        {tab === "stops" && (
          <>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                Abfahrt
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    if (e.target.value !== "") setStartTime(e.target.value);
                  }}
                  className={cn(inputClass, "w-28 py-1.5")}
                />
              </label>
              {stops.length > 2 && (
                <button
                  type="button"
                  disabled={route === null || optimize.isPending}
                  onClick={() => {
                    if (route !== null) optimize.mutate(route);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  {optimize.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Shuffle className="h-3.5 w-3.5" />
                  )}
                  Reihenfolge optimieren
                </button>
              )}
            </div>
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
                  ? "Füge unten Start und Ziel hinzu."
                  : "Wähle Sendungen aus oder füge Stopps von Hand hinzu."}
              </StatusMessage>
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
                      nextLeg={route?.legs.at(i) ?? null}
                      nextBreak={schedule?.entries.at(i + 1)?.breakMinutes ?? 0}
                      getDayLabel={(day) => formatDate(addDays(date, day))}
                      entry={schedule?.entries[i] ?? null}
                      lookup={lookupStates[i]}
                      showApproximate={!isAllApproximate}
                      isOffRoad={
                        routeError?.code === "NoSegment" &&
                        routeError.stopIndex === i
                      }
                      onChange={(changes) => update(stop.id, changes)}
                      onChangeType={(type) => handleChangeType(stop.id, type)}
                      onRemove={() => {
                        setOrderProblem(null);
                        setStops(stops.filter((s) => s.id !== stop.id));
                      }}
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
                onAdd={addStop}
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
            {routes.length > 1 && route !== null && (
              <section>
                <h2 className="mb-2 text-sm font-semibold text-slate-900">
                  Alternativen
                </h2>
                <div className="space-y-1.5">
                  {routes.map((r, i) => (
                    <label
                      key={i}
                      className="flex cursor-pointer items-center gap-2 text-sm tabular-nums text-slate-700"
                    >
                      <input
                        type="radio"
                        name="alternative"
                        checked={r === shownRoute}
                        onChange={() => selectRoute(i)}
                      />
                      {formatDecimal(r.distance / 1000, 0)} km,{" "}
                      {formatMinutes(r.duration / 60)}
                    </label>
                  ))}
                </div>
              </section>
            )}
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
            sendungen={sendungen}
            excludedIds={excludedIds}
            onToggle={toggleSendung}
            openSendungen={openSendungen}
            onAssign={canWrite ? handleAssign : null}
            isAssigning={assign.isPending}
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

/** 403 → "6:43 h" */
function formatHours(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} h`;
}

function KeyFigures({
  figures,
  isCalculating,
}: {
  figures: [label: string, value: string | null, note?: string][];
  isCalculating: boolean;
}) {
  return (
    <dl
      aria-busy={isCalculating}
      className="mt-3 grid grid-cols-4 divide-x divide-slate-200 rounded-lg bg-slate-50 py-2"
    >
      {figures.map(([label, value, note]) => (
        <div key={label} className="px-3">
          <dt className="text-[11px] text-slate-500">{label}</dt>
          <dd className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
            {value ??
              (isCalculating ? (
                <span className="my-1 block h-3 w-10 animate-pulse rounded bg-slate-200" />
              ) : (
                "–"
              ))}
            {note !== undefined && (
              <span className="block text-[11px] font-normal text-slate-500">
                {note}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Driving time against the 9 hours that are allowed on a normal day. */
function DrivingTimeBar({ schedule }: { schedule: Schedule }) {
  const { drivingMinutes, drivingStatus } = schedule;
  const limit = DRIVING_RULES.dailyDrivingWarning;
  const left = limit - drivingMinutes;
  return (
    <div className="mt-3">
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
            drivingStatus === "exceeded"
              ? "bg-red-600"
              : drivingStatus === "warning"
                ? "bg-amber-500"
                : "bg-emerald-600",
          )}
          style={{ width: `${Math.min(100, (drivingMinutes / limit) * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-slate-500">
        {left >= 0
          ? `Noch ${formatHours(left)} Lenkzeit bis zur 9-Stunden-Grenze`
          : `${formatHours(-left)} über der 9-Stunden-Grenze`}
      </p>
    </div>
  );
}

function ScheduleWarnings({
  schedule,
  lateCount,
}: {
  schedule: Schedule;
  lateCount: number;
}) {
  return (
    <>
      {lateCount > 0 && (
        <StatusMessage
          tone="error"
          title={
            lateCount === 1
              ? "Ein Zeitfenster wird verpasst"
              : `${lateCount} Zeitfenster werden verpasst`
          }
        >
          Starte früher, ändere die Reihenfolge oder passe das Zeitfenster an.
        </StatusMessage>
      )}
      {schedule.drivingStatus === "warning" && (
        <StatusMessage tone="warning" title="Lenkzeit ab 9 Stunden">
          Mehr als 9 Stunden sind nur zweimal pro Woche erlaubt, höchstens 10.
        </StatusMessage>
      )}
      {schedule.drivingStatus === "exceeded" && (
        <StatusMessage tone="error" title="Lenkzeit nicht zulässig">
          Die Tour liegt über 10 Stunden Lenkzeit. Teile sie auf mehrere Tage
          oder Fahrer auf.
        </StatusMessage>
      )}
    </>
  );
}

function RouteErrorMessage({
  error,
  onRetry,
}: {
  error: RouteRequestError;
  onRetry: () => void;
}) {
  if (error.code === "NoRoute")
    return (
      <StatusMessage tone="error" title="Keine Route gefunden">
        Zwischen den Stopps gibt es keine Straßenverbindung. Prüfe, ob ein Stopp
        am falschen Ort liegt.
      </StatusMessage>
    );
  if (error.code === "NoSegment")
    return (
      <StatusMessage tone="error" title="Ein Stopp liegt an keiner Straße">
        {error.stopIndex === undefined
          ? "Verschiebe den Marker auf der Karte näher an eine Straße."
          : `Verschiebe den Marker von Stopp ${error.stopIndex + 1} auf der Karte näher an eine Straße.`}
      </StatusMessage>
    );
  return (
    <StatusMessage
      tone="error"
      title="Routenserver nicht erreichbar"
      action={{ label: "Erneut berechnen", onClick: onRetry }}
    >
      Deine Stopps bleiben erhalten. Versuche es in einer Minute erneut.
    </StatusMessage>
  );
}

/** The match if there is exactly one and it is as precise as the address. */
function getClearHit(stop: Stop, hits: GeocodeHit[]): GeocodeHit | null {
  if (hits.length !== 1) return null;
  const isTooCoarse = hits[0].precision === "place" && stop.lookup?.street !== "";
  return isTooCoarse ? null : hits[0];
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString();
}

const sumLate = (schedule: Schedule) =>
  schedule.entries.reduce((sum, entry) => sum + entry.lateMinutes, 0);
