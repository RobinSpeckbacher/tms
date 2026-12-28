/**
 * Geocoding in the browser. Goes through /api/geocode, which talks to
 * Nominatim and keeps its limit of one request per second for the whole app.
 */
import type { AddressQuery, Coord, GeocodeHit } from "@/lib/routing/types";

export interface GeocodingResult {
  lat: number;
  lon: number;
  displayName: string;
}

const STORAGE_KEY = "tms.geocode.v1";
const MAX_STORED = 500;

/** Found addresses are kept in this browser. Nothing found is not stored. */
function readStored(): Record<string, GeocodeHit[]> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<
      string,
      GeocodeHit[]
    >;
  } catch {
    return {};
  }
}

function store(key: string, hits: GeocodeHit[]) {
  try {
    const entries = Object.entries({ ...readStored(), [key]: hits });
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries.slice(-MAX_STORED))),
    );
  } catch {
    // Storage full or blocked: the server still has its own cache.
  }
}

async function request(
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<GeocodeHit[]> {
  const key = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== ""),
  ).toString();
  const stored = readStored();
  if (Object.hasOwn(stored, key)) return stored[key];

  const response = await fetch(`/api/geocode?${key}`, { signal });
  if (!response.ok) throw new Error(`Geocoding failed: ${response.status}`);
  const { hits } = (await response.json()) as { hits: GeocodeHit[] };
  if (hits.length > 0) store(key, hits);
  return hits;
}

export const lookupAddress = (query: AddressQuery, signal?: AbortSignal) =>
  request({ ...query }, signal);

export const searchAddress = (q: string) => request({ q: q.trim() });

export async function reverseGeocode({ lat, lon }: Coord): Promise<string | null> {
  const hits = await request({ lat: lat.toFixed(5), lon: lon.toFixed(5) });
  return hits[0]?.label ?? null;
}

/**
 * Best match for a town, or null if there is none. Only for the distance
 * preview; the route planner lets the user choose between several matches.
 */
export async function geocodeLocation(
  plz: string,
  ort: string,
  land: string = "AT",
): Promise<GeocodingResult | null> {
  try {
    const hits = await request({ plz, city: ort, country: land });
    if (hits.length === 0) return null;
    const { coord, label } = hits[0];
    return { ...coord, displayName: label };
  } catch (error) {
    console.error("Geocoding failed:", error);
    return null;
  }
}
