import type { SavedRouteStatus } from "@/lib/routing/savedRoute";
import { cn } from "@/utils/cn";

const STATUS: Record<SavedRouteStatus, { label: string; className: string }> = {
  none: { label: "Nicht geplant", className: "bg-slate-100 text-slate-600" },
  saved: { label: "Geplant", className: "bg-emerald-50 text-emerald-700" },
  outdated: { label: "Veraltet", className: "bg-amber-50 text-amber-800" },
};

export function RouteStatusBadge({ status }: { status: SavedRouteStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        className,
      )}
    >
      {label}
    </span>
  );
}
