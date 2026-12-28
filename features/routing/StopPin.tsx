import { Building2, CloudSun, Flag, FlagTriangleRight, Package } from "lucide-react";
import type { StopType } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { useIsHighlighted } from "./highlight";
import { END_COLOR, START_COLOR, STOP_COLORS } from "./stopColors";

/** Everything the map shows about a stop when the mouse is over it. */
export interface StopCardData {
  address: string;
  typeLabel: string;
  /** "Ankunft 16:27, weiter 16:57" */
  time: string | null;
  window: string | null;
  late: string | null;
  isApproximate: boolean;
  shipment: {
    reference: string;
    customer: string | null;
    goods: string | null;
    /** "Geht nach 80331 München" */
    counterpart: string;
  } | null;
  /** What is on board when leaving */
  load: string | null;
  weather: string | null;
}

export interface MapStop {
  id: string;
  number: number;
  type: StopType;
  role: "start" | "end" | null;
  coord: { lon: number; lat: number };
  card: StopCardData;
}

const ROLE = {
  start: { label: "Start", color: START_COLOR, Icon: FlagTriangleRight },
  end: { label: "Ziel", color: END_COLOR, Icon: Flag },
};

export function StopPin({
  stop,
  isHovered,
  onHover,
}: {
  stop: MapStop;
  isHovered: boolean;
  onHover: (isHovered: boolean) => void;
}) {
  const { number, type, role, card } = stop;
  const isHighlighted = useIsHighlighted(stop.id);
  const flag = role === null ? null : ROLE[role];
  const place = card.address.split(", ")[0];
  return (
    <button
      type="button"
      aria-label={`${flag === null ? "" : `${flag.label}, `}Stopp ${number}: ${card.typeLabel}, ${place}`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className="relative block cursor-grab outline-none active:cursor-grabbing"
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-full border-[2.5px] border-white text-[13px] font-semibold text-white shadow-md transition-transform duration-150",
          flag === null ? "h-7 w-7" : "h-9 w-9",
          (isHovered || isHighlighted) && "scale-125 ring-2 ring-slate-900/40",
        )}
        style={{ backgroundColor: flag?.color ?? STOP_COLORS[type] }}
      >
        {flag === null ? number : <flag.Icon className="h-4.5 w-4.5" />}
      </span>
      {flag !== null && (
        <span
          className={cn(
            "absolute left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white py-0.5 pl-0.5 pr-2 text-xs font-semibold shadow-md",
            // Apart from each other if the tour ends where it started.
            role === "start" ? "bottom-full mb-1" : "top-full mt-1",
          )}
          style={{ color: flag.color }}
        >
          <span
            className="rounded-full px-1.5 py-px text-[11px] text-white"
            style={{ backgroundColor: flag.color }}
          >
            {flag.label}
          </span>
          {place}
        </span>
      )}
    </button>
  );
}

export function StopCard({ stop }: { stop: MapStop }) {
  const { card, type, role, number } = stop;
  const { shipment } = card;
  return (
    <div className="w-[272px] text-xs text-slate-600">
      <div className="border-b border-slate-100 px-3 py-2.5">
        <p className="flex items-center gap-1.5 font-medium">
          <span
            className="rounded px-1.5 py-px text-[11px] font-semibold text-white"
            style={{ backgroundColor: STOP_COLORS[type] }}
          >
            {number}. {card.typeLabel}
          </span>
          {role !== null && type !== role && ROLE[role].label}
        </p>
        <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
          {card.address}
        </p>
        {card.isApproximate && (
          <p className="text-amber-700">Straße fehlt, liegt in der Ortsmitte</p>
        )}
        {card.time !== null && (
          <p className="mt-1 font-medium tabular-nums text-slate-900">{card.time}</p>
        )}
        {card.window !== null && <p className="tabular-nums">{card.window}</p>}
        {card.late !== null && (
          <p className="font-semibold tabular-nums text-red-700">{card.late}</p>
        )}
      </div>
      {shipment !== null && (
        <div className="space-y-1 border-b border-slate-100 px-3 py-2.5">
          <p className="flex items-start gap-1.5">
            <Building2 className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className={cn(shipment.customer !== null && "font-semibold text-slate-900")}>
              {shipment.customer === null
                ? "Kein Kunde eingetragen"
                : `Kunde: ${shipment.customer}`}
            </span>
          </p>
          <p className="flex items-start gap-1.5">
            <Package className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              <span className="font-medium text-slate-900">{shipment.reference}</span>
              {shipment.goods !== null && `, ${shipment.goods}`}
              <br />
              {shipment.counterpart}
            </span>
          </p>
        </div>
      )}
      {(card.load !== null || card.weather !== null) && (
        <div className="space-y-1 px-3 py-2.5">
          {card.load !== null && <p>{card.load}</p>}
          {card.weather !== null && (
            <p className="flex items-center gap-1.5">
              <CloudSun className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              {card.weather}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
