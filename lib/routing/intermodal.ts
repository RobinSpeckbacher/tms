import { DRIVING_RULES } from "./config";
import { addDays } from "./drivingBans";
import { distanceKm, projectToLine, type RouteLine } from "./geo";
import { minuteAtKm, type TimelinePart } from "./timeline";
import type { Coord } from "./types";

/** Rolling road (ROLA): the whole truck goes by train, the driver comes along. */
interface Train {
  /** Latest check-in and when the truck is ready again, "HH:mm" */
  closing: string;
  ready: string;
  /** 1 Monday to 7 Sunday. Without the extra trains on days with a ban. */
  days: string;
}

interface RolaService {
  from: string;
  to: string;
  trains: Train[];
  /** Truck up to 40.5 t in euros without VAT, booked, 2027 */
  price: number;
}

/**
 * Rail Cargo Group, timetables valid from 13.12.2026 and prices from
 * 01.01.2027 (railcargo.com, "Fahrpläne & Preise"). Read on 28.12.2026.
 */
export const ROLA_VALID_FROM = "2026-12-13";
export const ROLA_VALID_TO = "2027-12-11";
export const ROLA_URL =
  "https://www.railcargo.com/de/leistungen/rollende-landstrasse/fahrplaene-preise";

const STATIONS: Record<string, Coord> = {
  Wörgl: { lon: 12.0391, lat: 47.4838 },
  Brenner: { lon: 11.5072, lat: 47.0108 },
  Trento: { lon: 11.0968, lat: 46.1058 },
  Wels: { lon: 14.0735, lat: 48.1887 },
  Maribor: { lon: 15.6519, lat: 46.5355 },
};

const train = (closing: string, ready: string, days: string): Train => ({
  closing,
  ready,
  days,
});

export const ROLA_SERVICES: RolaService[] = [
  {
    from: "Wörgl",
    to: "Brenner",
    price: 210,
    trains: [
      train("00:05", "02:50", "123456"),
      train("03:05", "05:50", "123456"),
      train("05:05", "07:50", "123456"),
      train("07:05", "09:50", "123456"),
      train("08:05", "10:50", "6"),
      train("09:05", "11:50", "123456"),
      train("10:05", "12:50", "6"),
      train("11:05", "13:50", "123456"),
      train("12:05", "14:50", "1234567"),
      train("13:05", "15:50", "67"),
      train("14:05", "16:50", "1234567"),
      train("15:05", "17:50", "23456"),
      train("16:05", "18:50", "712345"),
      train("18:05", "20:50", "712345"),
      train("20:05", "22:50", "712345"),
    ],
  },
  {
    from: "Brenner",
    to: "Wörgl",
    price: 169,
    trains: [
      train("02:20", "05:00", "123456"),
      train("05:20", "08:05", "123456"),
      train("07:20", "10:05", "123456"),
      train("09:20", "12:05", "123456"),
      train("10:20", "13:10", "6"),
      train("11:20", "14:05", "123456"),
      train("12:20", "15:10", "6"),
      train("13:20", "16:05", "123456"),
      train("14:20", "17:05", "1234567"),
      train("15:20", "18:05", "67"),
      train("16:20", "19:10", "1234567"),
      train("17:20", "20:05", "23456"),
      train("18:20", "21:10", "712345"),
      train("20:20", "23:05", "712345"),
      train("22:20", "01:05", "712345"),
    ],
  },
  {
    from: "Wörgl",
    to: "Trento",
    price: 427,
    trains: [train("17:15", "23:30", "712345")],
  },
  {
    from: "Trento",
    to: "Wörgl",
    price: 427,
    trains: [train("10:50", "17:30", "6"), train("20:50", "02:30", "12345")],
  },
  {
    from: "Wels",
    to: "Maribor",
    price: 640,
    trains: [
      train("08:45", "17:15", "6"),
      train("15:30", "00:45", "12345"),
      train("20:00", "04:15", "7"),
    ],
  },
  {
    from: "Maribor",
    to: "Wels",
    price: 640,
    trains: [train("10:30", "21:30", "6"), train("20:30", "05:15", "712345")],
  },
];

/** Trains with check-in shortly before this are missed. */
const CHECK_IN_MINUTES = 30;
const NEAR_STATION_KM = 12;

export interface RolaOption {
  from: string;
  to: string;
  fromPosition: Coord;
  toPosition: Coord;
  price: number;
  /** Kilometres of the route between the two stations */
  roadKm: number;
  roadMinutes: number;
  /** Minutes since midnight of the start day */
  reachedAt: number;
  closing: number;
  ready: number;
  /** Long enough for the driver's breaks; the driver travels along. */
  coversBreak: boolean;
}

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** First train that can still be reached, or null within four days. */
export function findTrain(
  trains: Train[],
  minute: number,
  date: string,
): { closing: number; ready: number } | null {
  const first = Math.floor(minute / 1440);
  for (let day = first; day <= first + 4; day++) {
    const iso = addDays(date, day);
    if (iso < ROLA_VALID_FROM || iso > ROLA_VALID_TO) return null;
    const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
    for (const { closing, ready, days } of trains) {
      const start = day * 1440 + toMinutes(closing);
      if (!days.includes(String(weekday)) || start < minute + CHECK_IN_MINUTES)
        continue;
      const end = day * 1440 + toMinutes(ready);
      return { closing: start, ready: end < start ? end + 1440 : end };
    }
  }
  return null;
}

/** Rolling roads whose two stations are both on the way. */
export function findRolaOptions(
  line: RouteLine,
  parts: TimelinePart[],
  date: string,
): RolaOption[] {
  return ROLA_SERVICES.flatMap(({ from, to, trains, price }) => {
    const start = projectToLine(line, STATIONS[from]);
    const end = projectToLine(line, STATIONS[to]);
    if (
      start.offKm > NEAR_STATION_KM ||
      end.offKm > NEAR_STATION_KM ||
      end.km <= start.km
    )
      return [];
    const reachedAt = minuteAtKm(parts, start.km);
    const next = findTrain(trains, reachedAt, date);
    if (next === null) return [];
    return [
      {
        from,
        to,
        fromPosition: STATIONS[from],
        toPosition: STATIONS[to],
        price,
        roadKm: end.km - start.km,
        roadMinutes: minuteAtKm(parts, end.km) - reachedAt,
        reachedAt,
        ...next,
        coversBreak: next.ready - next.closing >= DRIVING_RULES.breakMinutes,
      },
    ];
  });
}

/**
 * Transhipment terminals for containers, swap bodies and trailers.
 * Austria: list of the ministry (bmimi.gv.at). Germany, Italy: selection.
 * Positions: OpenStreetMap.
 */
export const TERMINALS: { name: string; position: Coord }[] = (
  [
    ["Cargo Center Graz", 15.4662, 46.9341],
    ["Ennshafen", 14.5022, 48.2237],
    ["Container Terminal Salzburg", 12.998, 47.8257],
    ["Terminal Hall in Tirol", 11.5016, 47.2769],
    ["Linz Stadthafen", 14.3142, 48.3114],
    ["Montan Terminal Kapfenberg", 15.3461, 47.4627],
    ["Hafen Krems", 15.6364, 48.4058],
    ["Hafen Wien Freudenau", 16.4684, 48.1795],
    ["Terminal Bludenz", 9.8148, 47.1552],
    ["Terminal St. Michael", 15.0096, 47.3469],
    ["Terminal Villach Süd", 13.8286, 46.5539],
    ["Terminal Wels", 14.0735, 48.1887],
    ["Terminal Wien Süd", 16.3671, 48.1301],
    ["Terminal Wolfurt", 9.734, 47.4585],
    ["München-Riem", 11.699, 48.1457],
    ["Burghausen", 12.8193, 48.1913],
    ["Regensburg Ost", 12.1428, 48.9999],
    ["TriCon Nürnberg", 11.0532, 49.3972],
    ["Augsburg-Oberhausen", 10.8697, 48.3841],
    ["Ulm", 9.9724, 48.4615],
    ["Kornwestheim", 9.1644, 48.8576],
    ["Karlsruhe", 8.4206, 48.9979],
    ["KTL Ludwigshafen", 8.4127, 49.5384],
    ["Frankfurt-Ost", 8.7213, 50.1165],
    ["Köln-Eifeltor", 6.9185, 50.8887],
    ["Duisburg DIT", 6.7307, 51.3937],
    ["Wuppertal", 7.2479, 51.2799],
    ["Dortmund", 7.4403, 51.5275],
    ["Göttingen", 9.9291, 51.5447],
    ["Hannover-Linden", 9.6996, 52.3542],
    ["Erfurt-Vieselbach", 11.1268, 50.9909],
    ["Schkopau", 11.9657, 51.3886],
    ["Großbeeren (Berlin)", 13.2912, 52.364],
    ["Hamburg-Billwerder", 10.1111, 53.5074],
    ["Verona Quadrante Europa", 10.924, 45.4201],
    ["Trento Interbrennero", 11.0968, 46.1058],
    ["Interporto Trieste", 13.8242, 45.6985],
  ] satisfies [string, number, number][]
).map(([name, lon, lat]) => ({ name, position: { lon, lat } }));

/** Greenhouse gases in g per tonne-kilometre: German Environment Agency, TREMOD, 2024. */
export const CO2_ROAD = 101;
export const CO2_RAIL = 14;
const MIN_ROUTE_KM = 300;
const MAX_ACCESS_KM = 100;
/** Roads are longer than the straight line. */
const DETOUR = 1.25;

export interface CombinedOption {
  start: { name: string; position: Coord; accessKm: number };
  end: { name: string; position: Coord; accessKm: number };
  railKm: number;
  /** Share of greenhouse gases saved against the road, 0 to 1 */
  saving: number;
}

const toPoint = ({ lon, lat }: Coord): [number, number] => [lon, lat];

/**
 * Terminals near both ends of a long tour. Whether a train runs between them
 * is not known here; that has to be asked at the operator.
 */
export function findCombinedOption(
  start: Coord,
  end: Coord,
  roadKm: number,
): CombinedOption | null {
  if (roadKm < MIN_ROUTE_KM) return null;
  const nearest = (coord: Coord) =>
    TERMINALS.map((terminal) => ({
      ...terminal,
      accessKm: distanceKm(toPoint(coord), toPoint(terminal.position)) * DETOUR,
    })).sort((a, b) => a.accessKm - b.accessKm)[0];
  const [first, last] = [nearest(start), nearest(end)];
  if (first.accessKm > MAX_ACCESS_KM || last.accessKm > MAX_ACCESS_KM) return null;
  const railKm =
    distanceKm(toPoint(first.position), toPoint(last.position)) * DETOUR;
  // A round trip ends where it began.
  if (railKm < MIN_ROUTE_KM * 0.7) return null;
  const combined =
    (first.accessKm + last.accessKm) * CO2_ROAD + railKm * CO2_RAIL;
  return {
    start: first,
    end: last,
    railKm,
    saving: 1 - combined / (roadKm * CO2_ROAD),
  };
}
