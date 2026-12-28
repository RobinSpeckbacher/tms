import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Info, Mountain } from "lucide-react";
import { toast } from "react-toastify";
import { PROFILE } from "@/lib/routing/config";
import type { RouteLine } from "@/lib/routing/geo";
import { minuteAtKm, type TimelinePart } from "@/lib/routing/timeline";
import { cn } from "@/utils/cn";
import { TripBar } from "./TripBar";
import { createTripClock } from "./tripClock";

/** MapLibre needs the browser, so it is only loaded there. */
const RoutingMap = dynamic(() => import("./RoutingMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center bg-slate-100 text-sm text-slate-500">
      Karte wird geladen…
    </div>
  ),
});

type MapProps = Omit<
  React.ComponentProps<typeof RoutingMap>,
  "trip" | "clock" | "isFollowing" | "onStopFollowing" | "is3D"
>;

export interface Trip {
  line: RouteLine;
  parts: TimelinePart[];
}

/** All driving of a tour in this time at speed 1. */
const PLAY_SECONDS = 45;
/** Breaks and loading are only hinted at. */
const REST_FACTOR = 8;
/** Slower than this the 3D view is switched off, after a moment to load. */
const SLOW_FRAME_MS = 45;
const WARM_UP_FRAMES = 90;
const CHECKED_FRAMES = 60;

/** Map with the notes that belong to it and the tour to play. */
export function MapArea({
  trip = null,
  ...props
}: MapProps & { trip?: Trip | null }) {
  const [clock] = useState(createTripClock);
  /** The truck is on the map, moving or not. */
  const [isOpen, setIsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [is3D, setIs3D] = useState(false);

  const start = trip?.parts.at(0)?.from ?? 0;
  const end = trip?.parts.at(-1)?.to ?? 0;

  useEffect(() => {
    if (!isPlaying || trip === null) return;
    const driving = trip.parts
      .filter((p) => p.kind === "drive")
      .reduce((sum, p) => sum + p.to - p.from, 0);
    const rate = (driving / PLAY_SECONDS) * speed;
    let last = performance.now();
    let frames = 0;
    let slowMs = 0;
    let frame = 0;
    const step = (time: number) => {
      const ms = Math.max(0, time - last);
      last = time;
      frames++;
      if (is3D && frames > WARM_UP_FRAMES) {
        slowMs += ms;
        if (frames === WARM_UP_FRAMES + CHECKED_FRAMES) {
          if (slowMs / CHECKED_FRAMES > SLOW_FRAME_MS) {
            setIs3D(false);
            toast.info("3D ist aus, damit die Fahrt flüssig läuft.");
          }
          frames = WARM_UP_FRAMES;
          slowMs = 0;
        }
      }
      const at = Math.max(start, clock.get() ?? start);
      const part = trip.parts.find((p) => at < p.to);
      const factor = part?.kind === "drive" ? 1 : REST_FACTOR;
      const next = at + (Math.min(100, ms) / 1000) * rate * factor;
      if (next >= end) {
        clock.set(end);
        setIsPlaying(false);
        return;
      }
      clock.set(next, true);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, trip, speed, start, end, clock, is3D]);

  const hasToll = props.tollLines.length > 0;
  const { route } = props;

  const handlePlay = () => {
    const now = clock.get();
    if (now === null || now >= end) clock.set(start);
    if (
      !isOpen &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setIsFollowing(true);
      setIs3D(true);
    }
    setIsOpen(true);
    setIsPlaying(true);
  };

  return (
    <div className="relative min-h-[520px] min-w-0 flex-1">
      <div className="absolute inset-0">
        <RoutingMap
          {...props}
          is3D={is3D}
          trip={isOpen ? trip : null}
          clock={clock}
          isFollowing={isFollowing}
          onStopFollowing={() => setIsFollowing(false)}
        />
      </div>
      <div className="pointer-events-none absolute left-3 right-16 top-3 flex flex-wrap items-start gap-2 text-xs">
        <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-900 shadow-sm">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {PROFILE.shortNotice}
        </p>
        {hasToll && (
          <p className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 shadow-sm">
            <span className="h-1 w-6 rounded-full border-y border-blue-600 bg-amber-400" />
            Mautpflichtig
          </p>
        )}
      </div>
      <button
        type="button"
        aria-pressed={is3D}
        onClick={() => setIs3D(!is3D)}
        title="Gelände dreidimensional zeigen"
        className={cn(
          "absolute right-2.5 top-[118px] flex h-10 w-[31px] flex-col items-center justify-center rounded border text-[10px] font-semibold shadow-sm transition-colors",
          is3D
            ? "border-blue-600 bg-blue-600 text-white"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
        )}
      >
        <Mountain className="h-4 w-4" />
        3D
      </button>
      {trip !== null && route !== null && route.distance > 0 && (
        // Room for the attribution below and the assistant on the right.
        <div className="absolute bottom-9 left-3 right-[88px] max-w-3xl">
          <TripBar
            route={route}
            trip={trip}
            clock={clock}
            stops={props.stops}
            isPlaying={isPlaying}
            speed={speed}
            isFollowing={isFollowing}
            onPlay={handlePlay}
            onPause={() => setIsPlaying(false)}
            onSpeed={setSpeed}
            onFollow={() => setIsFollowing(true)}
            onSeek={(km) => {
              setIsOpen(true);
              clock.set(minuteAtKm(trip.parts, km));
            }}
            onClose={() => {
              clock.set(null);
              setIsOpen(false);
              setIsPlaying(false);
              setIsFollowing(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
