import { useMemo } from "react";
import { estimateToll } from "@/lib/routing/toll";
import type { RouteResult } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { formatDecimal, formatEuro, formatMinutes } from "@/utils/formatters";

/** The routes to choose from with what a dispatcher compares. */
export function Alternatives({
  routes,
  shownRoute,
  date,
  onSelect,
}: {
  routes: RouteResult[];
  shownRoute: RouteResult | null;
  date: string;
  onSelect: (index: number) => void;
}) {
  const tolls = useMemo(
    () => routes.map((route) => estimateToll(route.roads, date)),
    [routes, date],
  );
  const fastest = Math.min(...routes.map((r) => r.duration));
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-slate-900">
        Routen zur Auswahl
      </legend>
      <div className="space-y-2">
        {routes.map((route, i) => {
          const toll = tolls[i];
          const later = (route.duration - fastest) / 60;
          return (
            <label
              key={i}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 tabular-nums has-focus-visible:ring-2 has-focus-visible:ring-blue-600",
                route === shownRoute
                  ? "border-blue-600 bg-blue-50"
                  : "border-slate-200 hover:bg-slate-50",
              )}
            >
              <input
                type="radio"
                name="alternative"
                className="sr-only"
                checked={route === shownRoute}
                onChange={() => onSelect(i)}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">
                  {formatMinutes(route.duration / 60)}
                </span>
                <span className="block text-xs text-slate-500">
                  {later < 1 ? "Am schnellsten" : `${formatMinutes(later)} länger`}
                </span>
              </span>
              <span className="text-right text-xs text-slate-600">
                <span className="block">{formatDecimal(route.distance / 1000, 0)} km</span>
                <span className="block">
                  {toll === null
                    ? "Maut offen"
                    : `Maut ${toll.missingCountries.length > 0 ? "ab " : ""}${formatEuro(toll.total)}`}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
