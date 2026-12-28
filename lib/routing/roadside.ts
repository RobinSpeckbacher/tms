import { createRouteLine, projectToLine, type RouteLine } from "./geo";
import restAreas from "./restAreas.json";
import type {
  Coord,
  Parking,
  RoadsideResult,
  TrafficEvent,
} from "./types";

/**
 * Server only: live traffic and truck parking next to a route.
 * Germany: open interface of Autobahn GmbH. Austria: named rest areas from
 * OpenStreetMap (December 2026); there is no free traffic source for Austria.
 */
const API = "https://verkehr.autobahn.de/o/autobahn";
const TRAFFIC_TTL_MS = 5 * 60 * 1000;
const PARKING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ROADS = 20;
/** The line of the request is thinned out, so it can be off by a few 100 m. */
const NEAR_KM = 0.5;

interface AutobahnItem {
  identifier: string;
  title: string;
  subtitle: string;
  display_type: string;
  future: boolean;
  isBlocked: string;
  delayTimeValue?: string;
  coordinate: { lat: number; long: number };
  description: string[];
  geometry?: { type: string; coordinates: [number, number][] };
}
type Service = "warning" | "closure" | "roadworks" | "parking_lorry";

// Held per server process.
const cache = new Map<string, { until: number; items: Promise<AutobahnItem[]> }>();

function load(road: string, service: Service): Promise<AutobahnItem[]> {
  const url = `${API}/${road}/services/${service}`;
  const known = cache.get(url);
  if (known !== undefined && known.until > Date.now()) return known.items;
  const items = (async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Autobahn API: ${response.status}`);
    const body = (await response.json()) as Record<string, AutobahnItem[]>;
    return body[service];
  })();
  const ttl = service === "parking_lorry" ? PARKING_TTL_MS : TRAFFIC_TTL_MS;
  cache.set(url, { until: Date.now() + ttl, items });
  items.catch(() => cache.delete(url));
  return items;
}

/** "31.12.26" → "2026-12-31" */
const toIso = (text: string) => {
  const [day, month, year] = text.split(".");
  return `20${year}-${month}-${day}`;
};

/** Whether the event is there on the day of the tour. */
export function isActiveOn(item: AutobahnItem, date: string, today: string) {
  const text = item.description.join("\n");
  // A traffic jam says nothing about another day.
  if (item.display_type === "WARNING" && item.delayTimeValue !== undefined)
    return date === today;
  const begin = /Beginn: (\d\d\.\d\d\.\d\d)/.exec(text)?.[1];
  const end = /\nEnde: (\d\d\.\d\d\.\d\d)/.exec(text)?.[1];
  if (begin !== undefined)
    return toIso(begin) <= date && (end === undefined || date <= toIso(end));
  // Short works list their days one by one.
  const days = text.match(/^\d\d\.\d\d\.\d\d/gm) ?? [];
  return days.length === 0 ? !item.future : days.some((day) => toIso(day) === date);
}

function toEvent(item: AutobahnItem, line: RouteLine): TrafficEvent | null {
  if (item.display_type === "CLOSURE_ENTRY_EXIT") return null;
  const position: Coord = { lon: item.coordinate.long, lat: item.coordinate.lat };
  const start = projectToLine(line, position);
  if (start.offKm > NEAR_KM) return null;
  const last = item.geometry?.coordinates.at(-1);
  if (last !== undefined) {
    const end = projectToLine(line, { lon: last[0], lat: last[1] });
    // The line runs in driving direction, so this is the other carriageway,
    // or the event is on a road that only crosses the route.
    if (end.km < start.km - 0.05 || end.offKm > NEAR_KM * 3) return null;
  }
  const text = item.description.join("\n");
  const delay = Number(item.delayTimeValue ?? 0);
  const width = /Durchfahrtsbreite: ([\d.]+) m/.exec(text)?.[1];
  return {
    id: item.identifier,
    kind:
      item.isBlocked === "true" || item.display_type === "CLOSURE"
        ? "closure"
        : item.display_type.includes("ROADWORKS")
          ? "roadworks"
          : delay > 0
            ? "jam"
            : "warning",
    title: item.title.replace(/\s+/g, " ").trim(),
    direction: item.subtitle.trim().replace("->", "→"),
    detail: item.description
      .filter((row) => row.startsWith("- "))
      .map((row) => row.slice(2))
      .join(", "),
    delayMinutes: delay,
    maxWidth: width === undefined ? null : Number(width),
    position,
    km: start.km,
  };
}

function toParking(item: AutobahnItem, line: RouteLine): Parking | null {
  const position: Coord = { lon: item.coordinate.long, lat: item.coordinate.lat };
  const { km, offKm } = projectToLine(line, position);
  if (offKm > NEAR_KM) return null;
  const spaces = /LKW Stellplätze: (\d+)/.exec(item.description.join("\n"))?.[1];
  return {
    id: item.identifier,
    name: item.subtitle.trim() || item.title,
    position,
    km,
    truckSpaces: spaces === undefined ? null : Number(spaces),
  };
}

export async function findRoadside(
  points: [number, number][],
  totalKm: number,
  roads: string[],
  date: string,
): Promise<RoadsideResult> {
  const line = createRouteLine(points, totalKm);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const requests = [...new Set(roads)].slice(0, MAX_ROADS).flatMap((road) =>
    (["warning", "closure", "roadworks", "parking_lorry"] as const).map(
      async (service) => ({ service, items: await load(road, service) }),
    ),
  );
  const results = await Promise.allSettled(requests);

  const traffic = new Map<string, TrafficEvent>();
  const parking: Parking[] = [];
  for (const result of results) {
    if (result.status === "rejected") continue;
    for (const item of result.value.items) {
      if (result.value.service === "parking_lorry") {
        const found = toParking(item, line);
        if (found !== null) parking.push(found);
      } else if (isActiveOn(item, date, today)) {
        const found = toEvent(item, line);
        // The same place is often reported by several sources.
        if (found !== null)
          traffic.set(`${found.kind}|${Math.round(found.km)}`, found);
      }
    }
  }
  for (const [lon, lat, name] of restAreas as [number, number, string, number][]) {
    const { km, offKm } = projectToLine(line, { lon, lat });
    if (offKm <= NEAR_KM)
      parking.push({
        id: `osm-${lon}-${lat}`,
        name,
        position: { lon, lat },
        km,
        truckSpaces: null,
      });
  }
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length > 0)
    console.error("Autobahn API:", failed.length, failed[0].reason);
  return {
    traffic: [...traffic.values()].sort((a, b) => a.km - b.km),
    parking: parking.sort((a, b) => a.km - b.km),
    isIncomplete: failed.length > 0,
  };
}
