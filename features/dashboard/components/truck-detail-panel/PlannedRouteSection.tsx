import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RouteStatusBadge } from "@/features/routing/RouteStatusBadge";
import type { SavedRoute, SavedRouteStatus } from "@/lib/routing/savedRoute";
import { formatClock } from "@/lib/routing/schedule";
import { formatDecimal, formatMinutes } from "@/utils/formatters";

/** What was planned for this truck in the route planner, and the way there. */
export function PlannedRouteSection({
  truckId,
  saved,
  status,
}: {
  truckId: string;
  saved: SavedRoute | null;
  status: SavedRouteStatus;
}) {
  const lastStop = saved?.schedule.entries.at(-1);

  return (
    <div className="border-t border-slate-200 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            Routenplanung
            <RouteStatusBadge status={status} />
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-slate-500">
            {status === "none" || saved === null || lastStop === undefined
              ? "Stopps, Zeitplan und Maut auf der Karte planen"
              : `${formatDecimal(saved.route.distance / 1000, 0)} km · ${formatMinutes(saved.schedule.drivingMinutes)} Lenkzeit · Ankunft ${formatClock(lastStop.arrival)}`}
          </p>
        </div>
        <Link
          href={`/routing?truck=${truckId}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
        >
          {status === "none" ? "Route planen" : "Route öffnen"}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
