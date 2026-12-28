import type { Coord, GeocodeHit } from "./types";

/** Server only: talks to Nominatim. */
const NOMINATIM_URL = (
  process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org"
).replace(/\/$/, "");
const USER_AGENT = process.env.NOMINATIM_USER_AGENT ?? "tms-portal/1.0";
/** The public server allows one request per second for the whole app. */
const MIN_INTERVAL_MS = NOMINATIM_URL.includes("nominatim.openstreetmap.org")
  ? 1100
  : 0;
const SAME_PLACE_METERS = 250;
const MAX_CACHE_ENTRIES = 5000;

interface NominatimItem {
  lat: string;
  lon: string;
  display_name: string;
  place_rank: number;
}

// Held per server process. Several instances would each keep their own pace.
const cache = new Map<string, NominatimItem[]>();
let queue: Promise<unknown> = Promise.resolve();

function request(
  path: "search" | "reverse",
  params: Record<string, string>,
): Promise<NominatimItem[]> {
  const url = `${NOMINATIM_URL}/${path}?${new URLSearchParams({ format: "jsonv2", ...params })}`;
  const cached = cache.get(url);
  if (cached !== undefined) return Promise.resolve(cached);

  const result = queue.then(async () => {
    // The same address may have been answered while this one was waiting.
    const answered = cache.get(url);
    if (answered !== undefined) return answered;
    const startedAt = Date.now();
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "Accept-Language": "de" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Nominatim: ${response.status}`);
      const body = (await response.json()) as
        | NominatimItem[]
        | NominatimItem
        | { error: unknown };
      const items = Array.isArray(body) ? body : "error" in body ? [] : [body];
      if (cache.size >= MAX_CACHE_ENTRIES)
        cache.delete(cache.keys().next().value!);
      cache.set(url, items);
      return items;
    } finally {
      const wait = MIN_INTERVAL_MS - (Date.now() - startedAt);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
  });
  queue = result.catch(() => undefined);
  return result;
}

function metresBetween(a: Coord, b: Coord): number {
  const x = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(x, b.lat - a.lat) * 111_320;
}

export function toHits(items: NominatimItem[]): GeocodeHit[] {
  const hits: GeocodeHit[] = [];
  for (const item of items) {
    const coord = { lon: Number(item.lon), lat: Number(item.lat) };
    // One building can hold several shops with the same address.
    if (hits.some((hit) => metresBetween(hit.coord, coord) < SAME_PLACE_METERS))
      continue;
    hits.push({
      label: item.display_name,
      coord,
      precision:
        item.place_rank >= 28
          ? "address"
          : item.place_rank >= 26
            ? "street"
            : "place",
    });
  }
  return hits;
}

export interface GeocodeQuery {
  q?: string;
  street?: string;
  plz?: string;
  city?: string;
  country?: string;
}

export async function searchAddress(query: GeocodeQuery): Promise<GeocodeHit[]> {
  if (query.q !== undefined)
    return toHits(await request("search", { q: query.q, limit: "5" }));

  const town: Record<string, string> = { limit: "5" };
  if (query.city) town.city = query.city;
  if (query.plz) town.postalcode = query.plz;
  if (query.country?.length === 2)
    town.countrycodes = query.country.toLowerCase();
  if (query.street) {
    const hits = toHits(
      await request("search", { ...town, street: query.street }),
    );
    if (hits.length > 0) return hits;
  }
  return toHits(await request("search", town));
}

export async function reverseGeocode(coord: Coord): Promise<GeocodeHit | null> {
  const items = await request("reverse", {
    lat: coord.lat.toFixed(5),
    lon: coord.lon.toFixed(5),
    zoom: "18",
  });
  return toHits(items)[0] ?? null;
}
