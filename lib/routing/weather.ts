import type { Coord, WeatherAt } from "./types";

/** Server only: forecast of MET Norway (CC BY 4.0), worldwide, about 9 days. */
const URL_BASE = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const USER_AGENT = process.env.NOMINATIM_USER_AGENT ?? "tms-portal/1.0";
const TTL_MS = 60 * 60 * 1000;
const MAX_ENTRIES = 500;

interface Forecast {
  properties: {
    timeseries: {
      time: string;
      data: {
        instant: { details: { air_temperature: number; wind_speed: number } };
        next_1_hours?: Period;
        next_6_hours?: Period;
      };
    }[];
  };
}
interface Period {
  summary: { symbol_code: string };
}

const cache = new Map<string, { until: number; forecast: Promise<Forecast> }>();

function load({ lat, lon }: Coord): Promise<Forecast> {
  // Two digits are about 1 km; the service asks for few different places.
  const url = `${URL_BASE}?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  const known = cache.get(url);
  if (known !== undefined && known.until > Date.now()) return known.forecast;
  const forecast = (async () => {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`MET Norway: ${response.status}`);
    return (await response.json()) as Forecast;
  })();
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(url, { until: Date.now() + TTL_MS, forecast });
  forecast.catch(() => cache.delete(url));
  return forecast;
}

/** Weather at a place and time, or null outside of the forecast. */
export async function getWeather(
  coord: Coord,
  time: string,
): Promise<WeatherAt | null> {
  const { timeseries } = (await load(coord)).properties;
  const target = Date.parse(time);
  // The current hour can already be missing.
  if (Date.parse(timeseries[0].time) > target + 60 * 60 * 1000) return null;
  const entry = timeseries.findLast((t) => Date.parse(t.time) <= target) ?? timeseries[0];
  const period = entry.data.next_1_hours ?? entry.data.next_6_hours;
  if (period === undefined || target - Date.parse(entry.time) > 6 * 60 * 60 * 1000)
    return null;
  const { air_temperature, wind_speed } = entry.data.instant.details;
  return {
    temperature: Math.round(air_temperature),
    windKmh: Math.round(wind_speed * 3.6),
    symbol: period.summary.symbol_code.replace(/_(day|night|polartwilight)$/, ""),
  };
}
