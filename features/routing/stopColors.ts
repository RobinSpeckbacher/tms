import type { StopType } from "@/lib/routing/types";

export const STOP_COLORS: Record<StopType, string> = {
  start: "#0f172a",
  load: "#059669",
  unload: "#155dfc",
  via: "#64748b",
  end: "#dc2626",
};
/** Colours of the first and the last stop of a tour, whatever happens there. */
export const START_COLOR = STOP_COLORS.start;
export const END_COLOR = STOP_COLORS.end;
