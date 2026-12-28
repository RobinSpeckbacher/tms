import type { Coord, GeocodeHit } from "./types";

/**
 * Server only: suggestions while typing. Photon is made for this, the public
 * Nominatim server forbids it.
 */
const PHOTON_URL = (process.env.PHOTON_URL ?? "https://photon.komoot.io").replace(/\/$/, "");
const MAX_ENTRIES = 1000;

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Partial<
    Record<
      | "type" | "name" | "street" | "housenumber" | "postcode" | "city" | "country",
      string
    >
  >;
}

const cache = new Map<string, GeocodeHit[]>();

export function toSuggestion({ geometry, properties: p }: PhotonFeature): GeocodeHit {
  const street = [p.street, p.housenumber].filter(Boolean).join(" ");
  const town = [p.postcode, p.city].filter(Boolean).join(" ");
  const parts = [p.name, street, p.name === p.city ? p.postcode : town, p.country];
  const [lon, lat] = geometry.coordinates;
  return {
    label: [...new Set(parts.filter(Boolean))].join(", "),
    coord: { lon, lat },
    precision:
      p.type === "house" ? "address" : p.type === "street" ? "street" : "place",
  };
}

export async function suggest(
  q: string,
  near: Coord | null,
  signal: AbortSignal,
): Promise<GeocodeHit[]> {
  const params = new URLSearchParams({ q, lang: "de", limit: "6" });
  if (near !== null) {
    params.set("lat", near.lat.toFixed(1));
    params.set("lon", near.lon.toFixed(1));
  }
  const key = params.toString();
  const known = cache.get(key);
  if (known !== undefined) return known;
  const response = await fetch(`${PHOTON_URL}/api/?${key}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  if (!response.ok) throw new Error(`Photon: ${response.status}`);
  const { features } = (await response.json()) as { features: PhotonFeature[] };
  const hits = features.map(toSuggestion);
  const unique = hits.filter(
    (hit, i) => hits.findIndex((other) => other.label === hit.label) === i,
  );
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, unique);
  return unique;
}
