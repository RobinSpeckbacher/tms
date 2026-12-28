import type { Schedule } from "./schedule";
import { getTourFingerprint, type TourSendung } from "./stops";
import type { Parking, RouteResult, Stop } from "./types";

/**
 * Saved routes. For now they are kept in this browser only; a table with the
 * usual department permissions can replace these two functions later.
 */
export interface SavedRoute {
  version: 1;
  truckId: string;
  date: string;
  startTime: string;
  stops: Stop[];
  route: RouteResult;
  schedule: Schedule;
  /** As typed, "" if empty */
  costs: { pricePerKm: string; fixedCosts: string; toll: string };
  /** Parking areas chosen for the breaks, missing in older routes. */
  pauses?: Parking[];
  profile: string;
  calculatedAt: string;
  /** Shipments on the truck that were left out of the route. */
  excludedIds?: string[];
  /** Shipment data the route was planned with. */
  fingerprint: string;
}

const MAX_POINTS = 1500;
const storageKey = (tenantId: string, truckId: string) =>
  `tms.route.${tenantId}.${truckId}`;

export type SavedRouteStatus = "none" | "saved" | "outdated";

/** Whether the truck still carries what its saved route was planned with. */
export function getSavedRouteStatus(
  saved: SavedRoute | null,
  date: string,
  sendungen: TourSendung[],
): SavedRouteStatus {
  if (saved === null || saved.date !== date) return "none";
  return saved.fingerprint === getTourFingerprint(sendungen)
    ? "saved"
    : "outdated";
}

/** Fewer points, so that many routes fit into the browser's storage. */
export function thinOut<T>(points: T[], max = MAX_POINTS): T[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/** Throws if the browser refuses to store it. */
export function saveRoute(tenantId: string, saved: SavedRoute) {
  const { route } = saved;
  const small: SavedRoute = {
    ...saved,
    route: {
      ...route,
      geometry: thinOut(route.geometry),
      roads: route.roads.map((road) => ({
        ...road,
        coordinates: thinOut(road.coordinates, 200),
      })),
    },
  };
  localStorage.setItem(
    storageKey(tenantId, saved.truckId),
    JSON.stringify(small),
  );
}

export function loadSavedRoute(
  tenantId: string,
  truckId: string,
): SavedRoute | null {
  try {
    const value = localStorage.getItem(storageKey(tenantId, truckId));
    if (value === null) return null;
    const saved = JSON.parse(value) as SavedRoute;
    return saved.version === 1 ? saved : null;
  } catch {
    return null;
  }
}
