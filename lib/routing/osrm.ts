import borders from "./borders.json";
import { ROUTING_CONFIG } from "./config";
import { createRouteLine } from "./geo";
import type {
  Coord,
  CountrySpan,
  MatrixResult,
  RoadSegment,
  RouteResult,
  RoutingErrorCode,
} from "./types";

/** Server only: talks to OSRM. */
const OSRM_URL = (
  process.env.OSRM_URL ?? "https://router.project-osrm.org"
).replace(/\/$/, "");
const MAX_SPEED = ROUTING_CONFIG.maxSpeedKmh / 3.6;

export class RoutingError extends Error {
  constructor(
    readonly code: RoutingErrorCode,
    readonly stopIndex?: number,
  ) {
    super(code);
  }
}

type Point = [number, number];

interface OsrmRoute {
  distance: number;
  geometry: { coordinates: Point[] };
  legs: {
    distance: number;
    annotation: { distance: number[]; duration: number[] };
    steps: { distance: number; ref?: string; geometry: { coordinates: Point[] } }[];
  }[];
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: OsrmRoute[];
  waypoints?: { distance: number }[];
  sources?: { distance: number }[];
  durations?: (number | null)[][];
  distances?: (number | null)[][];
}

async function request(
  service: "route" | "table",
  coords: Coord[],
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<OsrmResponse> {
  const path = coords
    .map(({ lon, lat }) => `${lon.toFixed(6)},${lat.toFixed(6)}`)
    .join(";");
  let body: OsrmResponse;
  try {
    const response = await fetch(
      `${OSRM_URL}/${service}/v1/driving/${path}?${new URLSearchParams(params)}`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) },
    );
    // OSRM explains errors in the body, also with status 400.
    body = (await response.json()) as OsrmResponse;
  } catch {
    throw new RoutingError("Unreachable");
  }

  if (body.code === "NoRoute" || body.code === "NoTable")
    throw new RoutingError("NoRoute");
  if (body.code === "NoSegment") {
    const index = /coordinate (\d+)/.exec(body.message ?? "")?.[1];
    throw new RoutingError(
      "NoSegment",
      index === undefined ? undefined : Number(index),
    );
  }
  if (body.code !== "Ok") throw new RoutingError("Unreachable");

  // OSRM moves a point to the nearest road, however far away that is.
  const offRoad = (body.waypoints ?? body.sources ?? []).findIndex(
    (waypoint) => waypoint.distance > ROUTING_CONFIG.maxSnapMeters,
  );
  if (offRoad !== -1) throw new RoutingError("NoSegment", offRoad);
  return body;
}

export async function fetchRoutes(
  coords: Coord[],
  withAlternatives: boolean,
  signal: AbortSignal,
): Promise<RouteResult[]> {
  const body = await request(
    "route",
    coords,
    {
      geometries: "geojson",
      overview: "full",
      // The road names in the steps are needed for the toll.
      steps: "true",
      annotations: "distance,duration",
      alternatives: String(withAlternatives && coords.length === 2),
    },
    signal,
  );
  if (body.routes === undefined || body.routes.length === 0)
    throw new RoutingError("NoRoute");
  return body.routes.map(toRouteResult);
}

export function toRouteResult(route: OsrmRoute): RouteResult {
  const legs = route.legs.map(({ distance, annotation }) => ({
    distance,
    duration: annotation.duration.reduce(
      (sum, seconds, i) =>
        sum + Math.max(seconds, annotation.distance[i] / MAX_SPEED),
      0,
    ),
  }));
  const geometry = route.geometry.coordinates.map(round);
  return {
    distance: route.distance,
    duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
    legs,
    geometry,
    roads: collectRoads(route),
    countries: collectCountries(geometry, route.distance / 1000),
  };
}

/** Looks up the country every few kilometres, which is exact enough here. */
function collectCountries(geometry: Point[], totalKm: number): CountrySpan[] {
  const { points, km } = createRouteLine(geometry, totalKm);
  const spans: CountrySpan[] = [];
  let nextKm = 0;
  for (const [i, point] of points.entries()) {
    if (km[i] < nextKm) continue;
    nextKm = km[i] + 2;
    const country = findCountry(point);
    const previous = spans.at(-1);
    if (previous?.country === country) continue;
    if (previous !== undefined) previous.toKm = km[i];
    spans.push({ country, fromKm: km[i], toKm: totalKm });
  }
  return spans;
}

function round([lon, lat]: Point): Point {
  return [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
}

/** Numbered roads of the route, joined while road and country stay the same. */
function collectRoads(route: OsrmRoute): RoadSegment[] {
  const segments: RoadSegment[] = [];
  let isConnected = false;
  for (const step of route.legs.flatMap((leg) => leg.steps)) {
    // Several numbers on one road: "A 8; E 52"
    const road = step.ref?.split(";")[0].trim() ?? "";
    const coordinates = step.geometry.coordinates.map(round);
    if (road === "" || coordinates.length < 2) {
      isConnected = false;
      continue;
    }
    const country = findCountry(coordinates[Math.floor(coordinates.length / 2)]);
    const previous = segments.at(-1);
    if (
      isConnected &&
      previous?.road === road &&
      previous.country === country
    ) {
      previous.km += step.distance / 1000;
      previous.coordinates.push(...coordinates.slice(1));
      continue;
    }
    segments.push({ country, road, km: step.distance / 1000, coordinates });
    isConnected = true;
  }
  return segments;
}

/** "AT", "DE" or "other". Borders: Natural Earth 1:10m, public domain. */
export function findCountry([x, y]: Point): string {
  for (const [country, rings] of Object.entries(borders)) {
    for (const ring of rings) {
      let isInside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          isInside = !isInside;
      }
      if (isInside) return country;
    }
  }
  return "other";
}

export async function fetchMatrix(
  coords: Coord[],
  signal: AbortSignal,
): Promise<MatrixResult> {
  const { durations, distances } = await request(
    "table",
    coords,
    { annotations: "duration,distance" },
    signal,
  );
  if (durations === undefined || distances === undefined)
    throw new RoutingError("Unreachable");
  return {
    // The table has no segments, so the speed limit applies to the average.
    durations: durations.map((row, i) =>
      row.map((seconds, j) => {
        const metres = distances[i][j];
        if (seconds === null || metres === null)
          throw new RoutingError("NoRoute");
        return Math.max(seconds, metres / MAX_SPEED);
      }),
    ),
  };
}
