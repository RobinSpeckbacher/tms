import { memo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Pause, Play, RotateCcw, X } from "lucide-react";
import { formatClock } from "@/lib/routing/schedule";
import { kmAtMinute, type TimelinePart } from "@/lib/routing/timeline";
import type { RouteResult } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { formatDecimal } from "@/utils/formatters";
import { fetchElevation } from "./elevation";
import type { Trip } from "./MapArea";
import { END_COLOR, START_COLOR, STOP_COLORS } from "./stopColors";
import type { MapStop } from "./StopPin";
import { type TripClock, useShownMinute } from "./tripClock";

const SPEEDS = [1, 2, 4];
const formatHeight = (value: number) => `${formatDecimal(value, 0)} m`;

/** Elevation profile that is also the slider of the played tour. */
export function TripBar({
  route,
  trip,
  clock,
  stops,
  isPlaying,
  speed,
  isFollowing,
  onPlay,
  onPause,
  onSpeed,
  onFollow,
  onSeek,
  onClose,
}: {
  route: RouteResult;
  trip: Trip;
  clock: TripClock;
  stops: MapStop[];
  isPlaying: boolean;
  speed: number;
  isFollowing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onSpeed: (speed: number) => void;
  onFollow: () => void;
  onSeek: (km: number) => void;
  onClose: () => void;
}) {
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const minute = useShownMinute(clock);
  const { parts } = trip;
  /** Where the truck is, null before the tour is played. */
  const km = minute === null ? null : kmAtMinute(parts, minute);
  const isAtEnd = minute !== null && minute >= (parts.at(-1)?.to ?? 0);
  const totalKm = route.distance / 1000;
  const { data: profile, isError } = useQuery({
    queryKey: ["elevation", route.distance, route.geometry[0], route.geometry.length],
    queryFn: ({ signal }) => fetchElevation(route, signal),
    staleTime: Infinity,
    retry: 1,
  });
  const heightAt = (at: number) =>
    profile?.heights[Math.round((at / totalKm) * (profile.heights.length - 1))];
  const shownKm = hoverKm ?? km;
  const shownHeight = shownKm === null ? undefined : heightAt(shownKm);

  const marks = stops.map((stop, i) => {
    const meters = route.legs
      .slice(0, i)
      .reduce((sum, leg) => sum + leg.distance, 0);
    return { stop, share: Math.min(1, meters / route.distance) };
  });
  const Icon = isPlaying ? Pause : isAtEnd ? RotateCcw : Play;

  return (
    <section
      aria-label="Tour abspielen und Höhenprofil"
      className="rounded-xl border border-slate-200 bg-white/95 px-3 pb-2 pt-2.5 shadow-lg"
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={isPlaying ? onPause : onPlay}
          aria-label={isPlaying ? "Pause" : "Tour abspielen"}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Icon className="h-4 w-4" />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums text-slate-900">
          {minute === null ? "Tour abspielen" : describe(parts, minute, stops)}
        </p>
        {km !== null && (
          <>
            {!isFollowing && (
              <button
                type="button"
                onClick={onFollow}
                title="Kamera folgt dem LKW"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Mitfahren
              </button>
            )}
            <div role="group" aria-label="Geschwindigkeit" className="flex text-xs">
              {SPEEDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={speed === value}
                  onClick={() => onSpeed(value)}
                  className={cn(
                    "rounded px-1.5 py-1 font-medium",
                    speed === value
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  {value}×
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Abspielen beenden"
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <div
        className="relative mt-2 h-14"
        onPointerMove={(e) => {
          const { left, width } = e.currentTarget.getBoundingClientRect();
          const share = (e.clientX - left) / width;
          setHoverKm(Math.min(1, Math.max(0, share)) * totalKm);
        }}
        onPointerLeave={() => setHoverKm(null)}
      >
        {profile === undefined ? (
          <p className="absolute inset-x-0 top-4 text-center text-xs text-slate-500">
            {isError ? "Höhenprofil nicht verfügbar" : "Höhenprofil wird geladen…"}
          </p>
        ) : (
          <Profile heights={profile.heights} />
        )}
        <span className="absolute inset-x-0 bottom-0 h-px bg-slate-300" />
        {marks.map(({ stop, share }) => (
          <span
            key={stop.id}
            className="absolute bottom-0 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white"
            style={{
              left: `${share * 100}%`,
              backgroundColor:
                stop.role === "start"
                  ? START_COLOR
                  : stop.role === "end"
                    ? END_COLOR
                    : STOP_COLORS[stop.type],
            }}
          />
        ))}
        {km !== null && (
          <span
            className="absolute -bottom-1 top-0 w-0.5 -translate-x-1/2 bg-blue-700"
            style={{ left: `${(km / totalKm) * 100}%` }}
          />
        )}
        {hoverKm !== null && (
          <span
            className="absolute bottom-0 top-0 w-px bg-slate-500"
            style={{ left: `${(hoverKm / totalKm) * 100}%` }}
          />
        )}
        {shownKm !== null && shownHeight !== undefined && (
          <span
            className="pointer-events-none absolute top-0 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[11px] tabular-nums text-white"
            style={{
              left: `${(shownKm / totalKm) * 100}%`,
              // Stays inside at both ends.
              transform: `translateX(-${(shownKm / totalKm) * 100}%)`,
            }}
          >
            km {formatDecimal(shownKm, 0)}, {formatHeight(shownHeight)}
          </span>
        )}
        <input
          type="range"
          aria-label="Position auf der Strecke"
          aria-valuetext={`Kilometer ${formatDecimal(km ?? 0, 0)}`}
          min={0}
          max={totalKm}
          step="any"
          value={km ?? 0}
          onChange={(e) => onSeek(Number(e.target.value))}
          onKeyDown={(e) => {
            // With step "any" the browser would move in steps of 1 km.
            const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
            if (step === undefined) return;
            e.preventDefault();
            onSeek(Math.min(totalKm, Math.max(0, (km ?? 0) + step)));
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <p className="mt-2 flex justify-between gap-3 text-[11px] tabular-nums text-slate-500">
        <span>0 km</span>
        {profile !== undefined && (
          <span
            className="truncate"
            title="Höhe des Geländes. Tunnel sind nicht berücksichtigt."
          >
            Höchster Punkt im Gelände {formatHeight(profile.highest.height)} bei km{" "}
            {formatDecimal(profile.highest.km, 0)}
          </span>
        )}
        <span>{formatDecimal(totalKm, 0)} km</span>
      </p>
    </section>
  );
}

const Profile = memo(function Profile({ heights }: { heights: number[] }) {
  const low = Math.min(...heights);
  // A flat route should look flat.
  const range = Math.max(300, Math.max(...heights) - low);
  const last = heights.length - 1;
  const path = heights
    .map((h, i) => `${(i / last) * 100},${92 - ((h - low) / range) * 86}`)
    .join(" L");
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute inset-0 h-full w-full"
    >
      <path d={`M0,100 L${path} L100,100 Z`} fill="#155dfc" fillOpacity={0.12} />
      <path
        d={`M${path}`}
        fill="none"
        stroke="#155dfc"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});

/** "10:32, Fahrt nach München, noch 84 km" */
function describe(parts: TimelinePart[], minute: number, stops: MapStop[]) {
  const part = parts.find((p) => minute < p.to) ?? parts[parts.length - 1];
  const stop = stops.at(part.stopIndex);
  const place = stop?.card.address.split(", ")[0] ?? "";
  const time = formatClock(minute);
  if (minute >= parts[parts.length - 1].to) return `${time}, angekommen in ${place}`;
  if (part.kind === "break") return `${time}, Lenkpause`;
  if (part.kind === "wait") return `${time}, wartet in ${place}`;
  if (part.kind === "service") return `${time}, ${stop?.card.typeLabel ?? ""} in ${place}`;
  const target = parts.findLast(
    (p) => p.kind === "drive" && p.stopIndex === part.stopIndex,
  )!;
  const left = target.toKm - kmAtMinute(parts, minute);
  return `${time}, Fahrt nach ${place}, noch ${formatDecimal(left, 0)} km`;
}
