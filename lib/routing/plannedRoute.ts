import type { TruckRouteResult } from "@/hooks/useTruckRoute";
import { formatDistance, formatDuration } from "@/services/osrmService";
import { computeCosts, parseGermanNumber, type Costs } from "./costs";
import type { SavedRoute } from "./savedRoute";
import { estimateToll, type TollEstimate } from "./toll";
import type { RouteResult, Stop } from "./types";

export interface RouteCosts extends Costs {
  fixedCosts: number | null;
  toll: number | null;
}

/** Costs of a route; a typed toll takes the place of the estimate. */
export function getRouteCosts(
  route: RouteResult | null,
  estimate: TollEstimate | null,
  fields: SavedRoute["costs"],
): RouteCosts {
  const fixedCosts = parseGermanNumber(fields.fixedCosts);
  const toll =
    fields.toll.trim() !== ""
      ? parseGermanNumber(fields.toll)
      : route === null || estimate === null || estimate.missingCountries.length > 0
        ? null
        : estimate.total;
  return {
    ...computeCosts({
      km: route === null ? null : route.distance / 1000,
      pricePerKm: parseGermanNumber(fields.pricePerKm),
      fixedCosts,
      toll,
    }),
    fixedCosts,
    toll,
  };
}

const getPlace = (stop: Stop) => stop.address.split(", ")[0];

/** A planned route in the form the truck details of the dashboard show. */
export function toTruckRoute({ route, stops }: SavedRoute): TruckRouteResult {
  let onBoard = 0;
  const legs = route.legs.map((leg, i) => {
    if (stops[i].type === "load") onBoard++;
    if (stops[i].type === "unload") onBoard--;
    return {
      from: getPlace(stops[i]),
      to: getPlace(stops[i + 1]),
      distanceKm: Math.round(leg.distance / 1000),
      durationSeconds: leg.duration,
      isDeadhead: onBoard <= 0 && leg.distance >= 100,
    };
  });
  const deadheadKm = legs.reduce(
    (sum, leg) => sum + (leg.isDeadhead ? leg.distanceKm : 0),
    0,
  );
  const totalKm = route.distance / 1000;
  const deadheadPercent = totalKm === 0 ? 0 : (deadheadKm / totalKm) * 100;
  return {
    totalKm,
    totalDurationSeconds: route.duration,
    totalDistanceFormatted: formatDistance(route.distance),
    totalDurationFormatted: formatDuration(route.duration),
    legs,
    deadheadKm,
    deadheadPercent,
    hasExcessiveDeadhead: deadheadPercent > 25,
  };
}

export const getPlannedCosts = (saved: SavedRoute): RouteCosts =>
  getRouteCosts(
    saved.route,
    estimateToll(saved.route.roads, saved.date),
    saved.costs,
  );
