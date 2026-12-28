import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounced } from "@/hooks/useDebounced";
import type { SavedRoute } from "@/lib/routing/savedRoute";
import type { Coord, RouteResult } from "@/lib/routing/types";
import { fetchRoutes, RouteRequestError } from "@/services/osrmService";

const DEBOUNCE_MS = 300;
const SLOW_AFTER_MS = 5000;
const NO_ROUTES: RouteResult[] = [];

const toKey = (coords: Coord[]) =>
  coords.map(({ lon, lat }) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(";");

const fromKey = (key: string): Coord[] =>
  key.split(";").map((pair) => {
    const [lon, lat] = pair.split(",").map(Number);
    return { lon, lat };
  });

function findRoute(routes: RouteResult[], index: number, saved: RouteResult | null) {
  if (saved !== null) {
    const same = routes.find((r) => Math.abs(r.distance - saved.distance) < 50);
    if (same !== undefined) return same;
  }
  return routes.length === 0 ? null : routes[Math.min(index, routes.length - 1)];
}

/**
 * Route through the points, calculated again shortly after each change.
 * React Query aborts requests that are no longer needed.
 */
export function useRoute(coords: Coord[], saved: SavedRoute | null) {
  const currentKey = coords.length < 2 ? "" : toKey(coords);
  const requestedKey = useDebounced(currentKey, DEBOUNCE_MS);
  // The saved route is shown until the current one arrives.
  const [initial] = useState(() =>
    saved === null
      ? null
      : {
          key: toKey(saved.stops.flatMap((stop) => stop.coord ?? [])),
          route: saved.route,
          calculatedAt: saved.calculatedAt,
        },
  );
  /** Chosen alternative, valid for these points only. */
  const [choice, setChoice] = useState({ key: "", index: 0 });

  const query = useQuery({
    queryKey: ["route", requestedKey],
    queryFn: ({ signal }) => fetchRoutes(fromKey(requestedKey), true, signal),
    enabled: requestedKey !== "",
    initialData:
      initial !== null && requestedKey === initial.key
        ? [initial.route]
        : undefined,
    initialDataUpdatedAt: 0,
    placeholderData: keepPreviousData,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  // The public server sometimes needs many seconds, the user should know why.
  const { isFetching } = query;
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!isFetching) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isFetching, requestedKey]);

  const queryClient = useQueryClient();

  const routes =
    currentKey === "" || query.data === undefined ? NO_ROUTES : query.data;
  const isChosen = choice.key === currentKey;
  const shownRoute = findRoute(
    routes,
    isChosen ? choice.index : 0,
    !isChosen && initial?.key === currentKey ? initial.route : null,
  );
  const isCurrent = requestedKey === currentKey;

  return {
    routes,
    /** Can be the previous route while a new one is calculated. */
    shownRoute,
    /** Only the route for the current points, for timetable and costs. */
    route: isCurrent && !query.isPlaceholderData ? shownRoute : null,
    error:
      isCurrent && query.error instanceof RouteRequestError ? query.error : null,
    isCalculating: currentKey !== "" && (query.isFetching || !isCurrent),
    isSlow,
    // 0: still the saved route, a new calculation was not possible.
    calculatedAt:
      query.dataUpdatedAt === 0 && initial !== null
        ? initial.calculatedAt
        : new Date(query.dataUpdatedAt).toISOString(),
    selectRoute: (index: number) => setChoice({ key: currentKey, index }),
    /** Stores a route that is already known, so it is not requested again. */
    rememberRoute: (points: Coord[], known: RouteResult) =>
      queryClient.setQueryData(["route", toKey(points)], [known]),
    retry: () => void query.refetch(),
  };
}
