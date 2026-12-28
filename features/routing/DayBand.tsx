import type { BanConflict } from "@/lib/routing/drivingBans";
import { formatClock } from "@/lib/routing/schedule";
import type { TimelinePart } from "@/lib/routing/timeline";
import { cn } from "@/utils/cn";
import { formatMinutes } from "@/utils/formatters";

const KINDS = {
  drive: { label: "Fahrt", color: "bg-[#155dfc]" },
  break: { label: "Pause", color: "bg-[#eda100]" },
  service: { label: "Standzeit", color: "bg-[#7c3aed]" },
  wait: { label: "Warten", color: "bg-slate-300" },
} as const;

/** The whole tour as a band of time: what the driver does when. */
export function DayBand({
  parts,
  bans,
}: {
  parts: TimelinePart[];
  bans: BanConflict[];
}) {
  const start = parts.at(0)?.from;
  const end = parts.at(-1)?.to;
  if (start === undefined || end === undefined || end <= start) return null;
  const span = end - start;
  const left = (minute: number) => `${((minute - start) / span) * 100}%`;
  const width = (from: number, to: number) => `${((to - from) / span) * 100}%`;
  const step = [60, 120, 180, 240, 360, 720].find((s) => span / s <= 6) ?? 1440;
  const ticks: number[] = [];
  for (let at = Math.ceil(start / step) * step; at <= end; at += step)
    // Not under the edge, where the text would be cut off.
    if (at - start > span * 0.03 && end - at > span * 0.03) ticks.push(at);

  return (
    <figure className="mt-3">
      <div className="relative h-3.5 overflow-hidden rounded">
        {parts.map((part) => (
          <span
            key={`${part.kind}${part.from}`}
            title={`${KINDS[part.kind].label}, ${formatClock(part.from)} bis ${formatClock(part.to)}`}
            className={cn(
              "absolute inset-y-0 border-r-2 border-white last:border-r-0",
              KINDS[part.kind].color,
            )}
            style={{ left: left(part.from), width: width(part.from, part.to) }}
          />
        ))}
      </div>
      {bans.length > 0 && (
        <div className="relative mt-0.5 h-1.5">
          {bans.map((ban) => (
            <span
              key={`${ban.country}${ban.drivingFrom}`}
              title={`Fahrverbot: ${ban.reason}`}
              className="absolute inset-y-0 rounded-full bg-red-600"
              style={{
                left: left(ban.drivingFrom),
                width: width(ban.drivingFrom, ban.drivingTo),
              }}
            />
          ))}
        </div>
      )}
      <div className="relative mt-1 h-3.5 text-[10px] tabular-nums text-slate-500">
        {ticks.map((at) => (
          <span
            key={at}
            className="absolute -translate-x-1/2"
            style={{ left: left(at) }}
          >
            {formatClock(at % 1440)}
          </span>
        ))}
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-slate-600">
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => {
          const minutes = parts
            .filter((part) => part.kind === kind)
            .reduce((sum, part) => sum + part.to - part.from, 0);
          return minutes < 1 ? null : (
            <span key={kind} className="inline-flex items-center gap-1">
              <span className={cn("h-2 w-2 rounded-sm", KINDS[kind].color)} />
              {KINDS[kind].label} {formatMinutes(minutes)}
            </span>
          );
        })}
        {bans.length > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-red-700">
            <span className="h-1.5 w-2 rounded-full bg-red-600" />
            Fahrverbot
          </span>
        )}
      </figcaption>
    </figure>
  );
}
