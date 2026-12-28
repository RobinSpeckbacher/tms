import { cn } from "@/utils/cn";
import { formatDecimal } from "@/utils/formatters";

const short = (value: number) =>
  formatDecimal(value, value % 1 === 0 ? 0 : 1);

/** How much of the truck is used, "16,4 / 24 t". */
export function LoadMeter({
  value,
  limit,
  unit,
  className,
}: {
  value: number;
  /** 0 if it is not entered at the truck */
  limit: number;
  unit: string;
  className?: string;
}) {
  const isOver = limit > 0 && value > limit;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs tabular-nums",
        isOver ? "font-semibold text-red-700" : "text-slate-600",
        className,
      )}
    >
      {limit > 0 && (
        <span className="h-1.5 w-full min-w-9 flex-1 overflow-hidden rounded-full bg-slate-200">
          <span
            className={cn(
              "block h-full rounded-full",
              isOver ? "bg-red-600" : "bg-emerald-600",
            )}
            style={{ width: `${Math.min(100, (value / limit) * 100)}%` }}
          />
        </span>
      )}
      <span className="whitespace-nowrap">
        {short(value)}
        {limit > 0 && ` / ${short(limit)}`} {unit}
      </span>
    </span>
  );
}
