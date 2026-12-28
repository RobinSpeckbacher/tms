import { ROUTING_CONFIG } from "./config";
import {
  STOP_TYPE_LABELS,
  type AddressQuery,
  type Stop,
  type StopType,
} from "./types";

export interface TourSendung {
  id: string;
  referenz: string;
  lade_plz: string | null;
  lade_ort: string;
  lade_adresse: string | null;
  lade_land: string | null;
  ladedatum: string;
  ladezeit: string | null;
  entlade_plz: string | null;
  entlade_ort: string;
  entlade_adresse: string | null;
  entlade_land: string | null;
  entladedatum: string;
  entladezeit: string | null;
}

export interface TourTruck {
  standort_plz?: string | null;
  standort_ort?: string | null;
  standort_land?: string | null;
}

export function createStop(type: StopType, partial: Partial<Stop> = {}): Stop {
  return {
    id: crypto.randomUUID(),
    type,
    address: "",
    coord: null,
    lookup: null,
    isApproximate: false,
    day: 0,
    windowFrom: "",
    windowTo: "",
    serviceMinutes:
      type === "load" || type === "unload"
        ? ROUTING_CONFIG.defaultServiceMinutes
        : 0,
    sendungId: null,
    sendungRef: null,
    ...partial,
  };
}

export function dayOffset(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

const text = (value: string | null | undefined) => value?.trim() ?? "";

export function formatAddress(query: AddressQuery): string {
  const town = [query.plz, query.city].filter(Boolean).join(" ");
  return [query.street, town, query.country].filter(Boolean).join(", ");
}

/**
 * Stops of a truck's shipments: per day first everything that is loaded, then
 * everything that is unloaded. A loading time is the earliest time, an
 * unloading time the latest one; both can be edited per stop.
 */
export function buildTourStops(
  truck: TourTruck,
  sendungen: TourSendung[],
  date: string,
): Stop[] {
  const stops = sendungen.flatMap((s) => {
    const loadDay = Math.max(0, dayOffset(date, s.ladedatum));
    const shared = { sendungId: s.id, sendungRef: s.referenz };
    const load: AddressQuery = {
      street: text(s.lade_adresse),
      plz: text(s.lade_plz),
      city: s.lade_ort.trim(),
      country: text(s.lade_land),
    };
    const unload: AddressQuery = {
      street: text(s.entlade_adresse),
      plz: text(s.entlade_plz),
      city: s.entlade_ort.trim(),
      country: text(s.entlade_land),
    };
    return [
      createStop("load", {
        ...shared,
        address: formatAddress(load),
        lookup: load,
        day: loadDay,
        windowFrom: text(s.ladezeit).slice(0, 5),
      }),
      createStop("unload", {
        ...shared,
        address: formatAddress(unload),
        lookup: unload,
        day: Math.max(loadDay, dayOffset(date, s.entladedatum)),
        windowTo: text(s.entladezeit).slice(0, 5),
      }),
    ];
  });
  stops.sort(
    (a, b) =>
      a.day - b.day ||
      Number(a.type === "unload") - Number(b.type === "unload"),
  );

  if (text(truck.standort_ort) === "") return stops;
  const home: AddressQuery = {
    street: "",
    plz: text(truck.standort_plz),
    city: text(truck.standort_ort),
    country: text(truck.standort_land),
  };
  return [
    createStop("start", { address: formatAddress(home), lookup: home }),
    ...stops,
  ];
}

/** Why this order is not possible, or null if it is. */
export function getOrderProblem(stops: Stop[]): string | null {
  for (const type of ["start", "end"] as const) {
    const label = STOP_TYPE_LABELS[type];
    if (stops.filter((s) => s.type === type).length > 1)
      return `Es kann nur einen Stopp vom Typ „${label}“ geben.`;
  }
  if (stops.findIndex((s) => s.type === "start") > 0)
    return "Der Start muss an erster Stelle stehen.";
  const end = stops.findIndex((s) => s.type === "end");
  if (end !== -1 && end !== stops.length - 1)
    return "Das Ziel muss an letzter Stelle stehen.";

  const loadIndex = new Map<string, number>();
  stops.forEach((s, i) => {
    if (s.type === "load" && s.sendungId !== null) loadIndex.set(s.sendungId, i);
  });
  for (const [index, stop] of stops.entries()) {
    if (stop.type !== "unload" || stop.sendungId === null) continue;
    if ((loadIndex.get(stop.sendungId) ?? -1) > index)
      return `Sendung ${stop.sendungRef ?? ""} muss geladen werden, bevor sie entladen wird.`;
  }
  return null;
}

/** Adds a stop where its type belongs: start first, end last. */
export function insertStop(stops: Stop[], stop: Stop): Stop[] {
  if (stop.type === "start") return [stop, ...stops];
  const end = stops.findIndex((s) => s.type === "end");
  return stop.type === "end" || end === -1
    ? [...stops, stop]
    : stops.toSpliced(end, 0, stop);
}

/**
 * Identifies the shipment data a route was planned with. If it differs later,
 * the saved route is outdated.
 */
export function getTourFingerprint(sendungen: TourSendung[]): string {
  return JSON.stringify(
    sendungen
      .map((s) => [
        s.id,
        s.lade_adresse, s.lade_plz, s.lade_ort, s.lade_land, s.ladedatum, s.ladezeit,
        s.entlade_adresse, s.entlade_plz, s.entlade_ort, s.entlade_land,
        s.entladedatum, s.entladezeit,
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
}

/** First and last stop of a tour, whatever happens there. */
export function getRole(stops: Stop[], index: number): "start" | "end" | null {
  const { type } = stops[index];
  if (type === "start" || type === "end") return type;
  if (stops.length < 2) return null;
  return index === 0 ? "start" : index === stops.length - 1 ? "end" : null;
}

/** Puts a new start or end in the place of the current one. */
export const replaceEndpoint = (stops: Stop[], stop: Stop): Stop[] =>
  insertStop(
    stops.filter((s) => s.type !== stop.type),
    stop,
  );

/** The same way back. */
export const reverseStops = (stops: Stop[]): Stop[] =>
  stops
    .map((stop): Stop => {
      if (stop.type === "start") return { ...stop, type: "end" };
      return stop.type === "end" ? { ...stop, type: "start" } : stop;
    })
    .reverse();

/** Adds a stop to the leg that contains a kilometre of the route. */
export function insertAtKm(
  stops: Stop[],
  legs: { distance: number }[],
  km: number,
  stop: Stop,
): Stop[] {
  let end = 0;
  const leg = legs.findIndex(({ distance }) => (end += distance / 1000) >= km);
  return stops.toSpliced(leg === -1 ? legs.length : leg + 1, 0, stop);
}
