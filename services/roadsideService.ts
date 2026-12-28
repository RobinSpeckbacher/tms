import { thinOut } from "@/lib/routing/savedRoute";
import type {
  Coord,
  GeocodeHit,
  RoadsideResult,
  RouteResult,
  WeatherAt,
} from "@/lib/routing/types";

/** Browser side of the route handlers for traffic, weather and suggestions. */
async function post<T>(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return (await response.json()) as T;
}

export const fetchRoadside = (
  route: RouteResult,
  date: string,
  signal?: AbortSignal,
) =>
  post<RoadsideResult>(
    "/api/routing/roadside",
    {
      points: thinOut(route.geometry, 1800),
      totalKm: route.distance / 1000,
      roads: [
        ...new Set(
          route.roads.flatMap(({ country, road }) => {
            const name = road.replaceAll(" ", "");
            return country === "DE" && /^A\d{1,3}$/.test(name) ? [name] : [];
          }),
        ),
      ],
      date,
    },
    signal,
  );

export async function fetchWeather(
  points: (Coord & { time: string })[],
  signal?: AbortSignal,
): Promise<(WeatherAt | null)[]> {
  const { weather } = await post<{ weather: (WeatherAt | null)[] }>(
    "/api/routing/weather",
    { points },
    signal,
  );
  return weather;
}

export async function fetchSuggestions(
  q: string,
  near: Coord | null,
  signal?: AbortSignal,
): Promise<GeocodeHit[]> {
  const params = new URLSearchParams({ q });
  if (near !== null) {
    params.set("lat", String(near.lat));
    params.set("lon", String(near.lon));
  }
  const response = await fetch(`/api/geocode/suggest?${params}`, { signal });
  if (!response.ok) throw new Error(`Suggestions: ${response.status}`);
  return ((await response.json()) as { hits: GeocodeHit[] }).hits;
}
