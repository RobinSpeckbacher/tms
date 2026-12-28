import { findPasses, type Projection, type RouteLine } from "./geo";
import { minuteAtKm, type TimelinePart } from "./timeline";
import type { Parking } from "./types";

/** Farther before the break too much driving time would be lost. */
const SEARCH_KM = 120;
const MAX_SPOTS = 5;
/** A chosen parking area farther away belongs to an earlier route. */
const ON_ROUTE_KM = 0.6;
/** Within the inaccuracy of the map the side cannot be told. */
const MIN_SIDE_KM = 0.025;

export interface PauseSpot {
  parking: Parking;
  km: number;
  /** Minutes since midnight of the start day */
  reachedAt: number;
  /** How much earlier than necessary the break would start. */
  minutesEarly: number;
}

export interface PlannedBreak {
  from: number;
  to: number;
  km: number;
  /** Stop the truck drives to */
  stopIndex: number;
  /** Chosen parking area, null while one has to be found. */
  parking: Parking | null;
  /** Reachable parking areas, the latest possible first. */
  spots: PauseSpot[];
}

const isReachable = ({ isRight, offKm }: Projection) =>
  isRight || offKm < MIN_SIDE_KM;

/** Chosen parking areas with their kilometre, if they are still on the way. */
export function placePauses(line: RouteLine, pauses: Parking[]) {
  return pauses
    .flatMap((parking) => {
      // Of several passes the one that was chosen.
      const [pass] = findPasses(line, parking.position, ON_ROUTE_KM)
        .filter(isReachable)
        .sort((a, b) => Math.abs(a.km - parking.km) - Math.abs(b.km - parking.km));
      return pass === undefined ? [] : [{ parking, km: pass.km }];
    })
    .sort((a, b) => a.km - b.km);
}

/** Without areas on the other side of the motorway, which cannot be reached. */
export function keepReachable(line: RouteLine, parking: Parking[]): Parking[] {
  return parking.flatMap((area) =>
    findPasses(line, area.position, ON_ROUTE_KM)
      .filter(isReachable)
      .map(({ km }) => ({ ...area, km })),
  );
}

export function getBreaks(
  parts: TimelinePart[],
  parking: Parking[],
  placed: { parking: Parking; km: number }[],
): PlannedBreak[] {
  const breaks = parts.filter((part) => part.kind === "break");
  return breaks.map(({ from, to, fromKm: km, stopIndex, isPlanned }, i) => {
    const chosen = isPlanned
      ? placed.find((pause) => Math.abs(pause.km - km) < 0.05)
      : undefined;
    const firstKm = Math.max(km - SEARCH_KM, (breaks[i - 1]?.fromKm ?? 0) + 5);
    return {
      from,
      to,
      km,
      stopIndex,
      parking: chosen?.parking ?? null,
      spots: isPlanned
        ? []
        : parking
            .filter((area) => area.km <= km && area.km >= firstKm)
            .sort((a, b) => b.km - a.km)
            .slice(0, MAX_SPOTS)
            .map((area) => {
              const reachedAt = minuteAtKm(parts, area.km);
              return {
                parking: area,
                km: area.km,
                reachedAt,
                minutesEarly: from - reachedAt,
              };
            }),
    };
  });
}

