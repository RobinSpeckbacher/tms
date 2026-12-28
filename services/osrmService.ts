/**
 * Routing in the browser. Goes through /api/routing, which talks to OSRM and
 * limits the driving time to truck speed.
 */
import type {
  Coord,
  MatrixResult,
  RouteLeg,
  RouteResult,
  RoutingErrorBody,
  RoutingErrorCode,
} from "@/lib/routing/types";

export type OsrmCoord = Coord;
export type OsrmLeg = RouteLeg;

/** Formats metres → "X km" */
export function formatDistance(metres: number): string {
  return `${(metres / 1000).toFixed(0)} km`;
}

/** Formats seconds → "Xh Ym" */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return `${h}h ${m}m`;
}

export class RouteRequestError extends Error {
  constructor(
    readonly code: RoutingErrorCode,
    readonly stopIndex?: number,
  ) {
    super(code);
  }
}

async function post<T>(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (response.ok) return (await response.json()) as T;
  const error = (await response.json().catch(() => null)) as
    | RoutingErrorBody
    | null;
  throw new RouteRequestError(error?.error ?? "Unreachable", error?.stopIndex);
}

/** Routes through all points, the recommended one first. */
export async function fetchRoutes(
  coords: Coord[],
  alternatives: boolean,
  signal?: AbortSignal,
): Promise<RouteResult[]> {
  const { routes } = await post<{ routes: RouteResult[] }>(
    "/api/routing/route",
    { coords, alternatives },
    signal,
  );
  return routes;
}

export const fetchMatrix = (coords: Coord[]) =>
  post<MatrixResult>("/api/routing/table", { coords });

export interface OsrmMultiRouteResult {
  /** Per-leg distance & duration (N-1 legs for N waypoints) */
  legs: OsrmLeg[];
  /** Total distance in metres */
  distance: number;
  /** Total duration in seconds */
  duration: number;
}

/** Distance and duration through all points, or null if there is no route. */
export async function fetchMultiWaypointRoute(
  waypoints: OsrmCoord[],
): Promise<OsrmMultiRouteResult | null> {
  if (waypoints.length < 2) return null;
  try {
    const [{ legs, distance, duration }] = await fetchRoutes(waypoints, false);
    return { legs, distance, duration };
  } catch {
    return null;
  }
}
