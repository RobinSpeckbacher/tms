import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  findBanConflicts,
  findNextBan,
  getAustrianNightMinutes,
} from "@/lib/routing/drivingBans";
import { createRouteLine, pointAtKm } from "@/lib/routing/geo";
import { findCombinedOption, findRolaOptions } from "@/lib/routing/intermodal";
import { getBreaks, keepReachable } from "@/lib/routing/pauses";
import { formatClock, type Schedule } from "@/lib/routing/schedule";
import { buildTimeline } from "@/lib/routing/timeline";
import type {
  Parking,
  RouteResult,
  Stop,
  TrafficEvent,
} from "@/lib/routing/types";
import { isRoughWeather } from "@/lib/routing/weatherText";
import { fetchRoadside, fetchWeather } from "@/services/roadsideService";
import { formatMinutes } from "@/utils/formatters";
import type { LegAlert } from "./LegRow";
import type { MapPoint } from "./RoutingMap";

/** Trucks are up to 2.55 m wide. */
const TRUCK_WIDTH = 2.55;

export const isTooNarrow = ({ maxWidth }: TrafficEvent) =>
  maxWidth !== null && maxWidth < TRUCK_WIDTH;

/** Works that do not slow anybody down are no reason to look twice. */
export const isAlert = (event: TrafficEvent) =>
  event.kind === "jam" ||
  event.kind === "closure" ||
  event.delayMinutes > 0 ||
  isTooNarrow(event);

/** A rolling road can also be a reason to take one of the other routes. */
function findRolaElsewhere(
  routes: RouteResult[],
  current: RouteResult,
  stops: Stop[],
  startMinutes: number,
  date: string,
) {
  for (const [index, route] of routes.entries()) {
    if (route === current || route.legs.length !== stops.length - 1) continue;
    const [option] = findRolaOptions(
      createRouteLine(route.geometry, route.distance / 1000),
      buildTimeline(startMinutes, stops, route.legs),
      date,
    );
    if (option !== undefined) return { index, route, option };
  }
  return null;
}

/** Everything about a route that a dispatcher should know beforehand. */
export function useRouteInsights({
  routes,
  route,
  stops,
  schedule,
  startMinutes,
  date,
  pauses,
  openBreakKm,
}: {
  /** All routes to choose from */
  routes: RouteResult[];
  route: RouteResult | null;
  stops: Stop[];
  schedule: Schedule | null;
  startMinutes: number;
  date: string;
  /** Parking areas chosen for breaks, with their kilometre */
  pauses: { parking: Parking; km: number }[];
  /** Break whose parking areas are being chosen */
  openBreakKm: number | null;
}) {
  // Only what the timetable depends on, so that a new address text is no reason.
  const stopKey = JSON.stringify(
    stops.map(({ day, windowFrom, windowTo, serviceMinutes }) => ({
      day,
      windowFrom,
      windowTo,
      serviceMinutes,
    })),
  );
  const trip = useMemo(() => {
    if (route === null) return null;
    const stopTimes = JSON.parse(stopKey) as Stop[];
    return {
      line: createRouteLine(route.geometry, route.distance / 1000),
      parts: buildTimeline(
        startMinutes,
        stopTimes,
        route.legs,
        pauses.map(({ km }) => km),
      ),
    };
  }, [route, stopKey, startMinutes, pauses]);

  const roadside = useQuery({
    queryKey: ["roadside", route?.distance, route?.geometry[0], route?.geometry.length, date],
    queryFn: ({ signal }) => fetchRoadside(route!, date, signal),
    enabled: route !== null && route.distance > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const weatherPoints =
    schedule === null
      ? []
      : stops.flatMap(({ coord }, i) => {
          if (coord === null) return [];
          const [year, month, day] = date.split("-").map(Number);
          const { arrival, departure } = schedule.entries[i];
          const time = new Date(year, month - 1, day, 0, i === 0 ? departure : arrival);
          // Full hours, so that small changes need no new forecast.
          time.setMinutes(0, 0, 0);
          return [{ lon: coord.lon, lat: coord.lat, time: time.toISOString() }];
        });
  const weather = useQuery({
    queryKey: ["weather", weatherPoints],
    queryFn: ({ signal }) => fetchWeather(weatherPoints, signal),
    enabled: weatherPoints.length > 0,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

  const first = stops.at(0)?.coord;
  const last = stops.at(-1)?.coord;
  const [startLon, startLat, endLon, endLat] = [
    first?.lon, first?.lat, last?.lon, last?.lat,
  ];
  const plan = useMemo(() => {
    if (trip === null || route === null) return null;
    const { line, parts } = trip;
    const { countries } = route;
    const isKnown =
      startLon !== undefined && startLat !== undefined &&
      endLon !== undefined && endLat !== undefined;
    const lastCountry = countries?.at(-1)?.country;
    const arrival = parts.at(-1)?.to ?? 0;
    const bans =
      countries === undefined ? [] : findBanConflicts(parts, countries, date);
    const nextBan =
      lastCountry === "AT" || lastCountry === "DE"
        ? findNextBan(lastCountry, arrival, date)
        : null;
    return {
      countries: countries ?? null,
      bans,
      // Arriving during a ban: it is already in the list.
      nextBan: bans.some(
        (ban) => ban.country === nextBan?.country && ban.day === nextBan.day,
      )
        ? null
        : nextBan,
      nightMinutes:
        countries === undefined ? 0 : getAustrianNightMinutes(parts, countries),
      usesBrenner: route.roads.some(
        ({ country, road }) => country === "AT" && road.replaceAll(" ", "") === "A13",
      ),
      rola: findRolaOptions(line, parts, date),
      combined: isKnown
        ? findCombinedOption(
            { lon: startLon, lat: startLat },
            { lon: endLon, lat: endLat },
            line.totalKm,
          )
        : null,
    };
  }, [trip, route, date, startLon, startLat, endLon, endLat]);

  const hasRola = (plan?.rola.length ?? 0) > 0;
  const rolaElsewhere = useMemo(
    () =>
      route === null || hasRola
        ? null
        : findRolaElsewhere(
            routes,
            route,
            JSON.parse(stopKey) as Stop[],
            startMinutes,
            date,
          ),
    [routes, route, hasRola, stopKey, startMinutes, date],
  );

  const line = trip?.line ?? null;
  const allParking = roadside.data?.parking;
  const parking = useMemo(
    () =>
      line === null || allParking === undefined
        ? []
        : keepReachable(line, allParking),
    [line, allParking],
  );
  const breaks = useMemo(
    () => (trip === null ? [] : getBreaks(trip.parts, parking, pauses)),
    [trip, parking, pauses],
  );

  const traffic = roadside.data?.traffic;
  const points = useMemo((): MapPoint[] => {
    if (line === null) return [];
    const stations = new Map<string, MapPoint>();
    for (const { from, to, fromPosition, toPosition, closing } of plan?.rola ?? []) {
      stations.set(from, {
        id: `rail-${from}`,
        kind: "rail",
        coord: fromPosition,
        title: `RoLa-Bahnhof ${from}`,
        detail: `Nächster Zug nach ${to}, Annahmeschluss ${formatClock(closing)}`,
      });
      if (!stations.has(to))
        stations.set(to, {
          id: `rail-${to}`,
          kind: "rail",
          coord: toPosition,
          title: `RoLa-Bahnhof ${to}`,
          detail: `Ankunft aus ${from}`,
        });
    }
    return [
      ...stations.values(),
      ...(traffic ?? [])
        .filter((e) => e.kind === "warning" || isAlert(e))
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          coord: e.position,
          title: e.title,
          detail: [
            e.delayMinutes > 0 && `${formatMinutes(e.delayMinutes)} Verzögerung`,
            e.detail || e.direction,
          ]
            .filter(Boolean)
            .join(", "),
        })),
      ...breaks.flatMap(({ from, km, parking: chosen, spots }): MapPoint[] => {
        if (chosen !== null)
          return [
            {
              id: `parking-${chosen.id}`,
              kind: "parking",
              coord: chosen.position,
              label: formatClock(from % 1440),
              title: chosen.name,
              detail: `Lenkpause um ${formatClock(from)}`,
            },
          ];
        const [lon, lat] = pointAtKm(line, km).position;
        return [
          {
            id: `break-${km}`,
            kind: "break",
            coord: { lon, lat },
            label: formatClock(from % 1440),
            title: `Pause spätestens ${formatClock(from)}`,
            detail: spots.length === 0 ? "Kein bekannter Parkplatz davor" : "Klicken und Parkplatz wählen",
          },
          ...(km !== openBreakKm
            ? []
            : spots.map(
                ({ parking: area, reachedAt }): MapPoint => ({
                  id: `parking-${area.id}`,
                  kind: "parking",
                  coord: area.position,
                  label: area.truckSpaces === null ? undefined : String(area.truckSpaces),
                  title: area.name,
                  detail: `Um ${formatClock(reachedAt)}, ${area.truckSpaces === null ? "Plätze unbekannt" : `${area.truckSpaces} LKW-Plätze`}. Klicken zum Einplanen.`,
                }),
              )),
        ];
      }),
    ];
  }, [line, plan, traffic, breaks, openBreakKm]);

  /** What is in the way, by the stop the truck drives to. */
  const legAlerts = useMemo(() => {
    const byStop = new Map<number, LegAlert[]>();
    if (trip === null) return byStop;
    const add = (stopIndex: number | undefined, alert: LegAlert) => {
      if (stopIndex === undefined) return;
      byStop.set(stopIndex, [...(byStop.get(stopIndex) ?? []), alert]);
    };
    for (const ban of plan?.bans ?? [])
      add(
        trip.parts.find((p) => p.kind === "drive" && p.to > ban.drivingFrom)?.stopIndex,
        {
          id: `${ban.country}${ban.day}${ban.reason}`,
          kind: "ban",
          text: `Fahrverbot ab ${formatClock(ban.drivingFrom)}: ${ban.reason}, ${ban.country === "AT" ? "Österreich" : "Deutschland"}${ban.limitedTo === undefined ? "" : " (nicht überall)"}`,
        },
      );
    for (const event of (traffic ?? []).filter(isAlert))
      add(trip.parts.find((p) => p.kind === "drive" && p.toKm >= event.km)?.stopIndex, {
        id: event.id,
        kind: "traffic",
        text: `${event.title}${event.delayMinutes > 0 ? `, ${formatMinutes(event.delayMinutes)} Verzögerung` : isTooNarrow(event) ? ", zu schmal für LKW" : ""}`,
      });
    return byStop;
  }, [trip, plan, traffic]);

  const alerts =
    (plan?.bans.length ?? 0) +
    (traffic ?? []).filter(isAlert).length +
    breaks.filter((pause) => pause.parking === null).length +
    (weather.data ?? []).filter((w) => w !== null && isRoughWeather(w)).length;

  return {
    trip,
    plan,
    rolaElsewhere,
    breaks,
    points,
    isParkingLoading: roadside.isPending,
    legAlerts,
    alerts,
    traffic: traffic ?? null,
    isTrafficIncomplete: roadside.data?.isIncomplete === true,
    hasTrafficFailed: roadside.isError,
    retryTraffic: () => void roadside.refetch(),
    /** One entry per stop, null outside of the forecast. */
    weather: weather.data ?? null,
    hasWeatherFailed: weather.isError,
  };
}

export type RouteInsights = ReturnType<typeof useRouteInsights>;
