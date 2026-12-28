import {
  getDriveSteps,
  getLegPauses,
  parseTime,
  type ScheduleStop,
} from "./schedule";
import type { RouteLeg } from "./types";

/** What the truck does from one minute to another, and on which kilometres. */
export interface TimelinePart {
  kind: "drive" | "break" | "wait" | "service";
  /** Minutes since midnight of the tour's start day. */
  from: number;
  to: number;
  fromKm: number;
  toKm: number;
  /** Stop the truck is at or drives to. */
  stopIndex: number;
  /** A break the user put here, not one that is due. */
  isPlanned: boolean;
}

/** The timetable of `computeSchedule` in single steps, for the same input. */
export function buildTimeline(
  startMinutes: number,
  stops: ScheduleStop[],
  legs: RouteLeg[],
  /** Kilometres at which a break is planned. */
  pauseKms: number[] = [],
): TimelinePart[] {
  const parts: TimelinePart[] = [];
  const legPauses = getLegPauses(legs, pauseKms);
  let clock = startMinutes;
  let km = 0;
  let sinceBreak = 0;
  const add = (
    kind: TimelinePart["kind"],
    minutes: number,
    distance: number,
    stopIndex: number,
    isPlanned = false,
  ) => {
    if (minutes <= 0) return;
    parts.push({
      kind,
      from: clock,
      to: clock + minutes,
      fromKm: km,
      toKm: km + distance,
      stopIndex,
      isPlanned,
    });
    clock += minutes;
    km += distance;
  };

  stops.forEach((stop, index) => {
    if (index > 0) {
      const leg = legs[index - 1];
      const driving = leg.duration / 60;
      const drive = getDriveSteps(driving, sinceBreak, legPauses[index - 1]);
      sinceBreak = drive.sinceBreak;
      for (const { kind, minutes, isPlanned } of drive.steps)
        add(
          kind,
          minutes,
          kind === "break" ? 0 : ((leg.distance / 1000) * minutes) / driving,
          index,
          isPlanned,
        );
    }
    const from = parseTime(stop.windowFrom);
    if (from !== null) add("wait", from + stop.day * 1440 - clock, 0, index);
    add("service", stop.serviceMinutes, 0, index);
  });
  return parts;
}

/** Where the truck is at a time. */
export function kmAtMinute(parts: TimelinePart[], minute: number): number {
  const part = parts.find((p) => minute < p.to);
  if (part === undefined) return parts.at(-1)?.toKm ?? 0;
  const share = Math.max(0, (minute - part.from) / (part.to - part.from));
  return part.fromKm + (part.toKm - part.fromKm) * share;
}

/** When the truck passes a kilometre. */
export function minuteAtKm(parts: TimelinePart[], km: number): number {
  const part = parts.find((p) => p.kind === "drive" && p.toKm >= km);
  if (part === undefined) return parts.at(-1)?.to ?? 0;
  const length = part.toKm - part.fromKm;
  const share = length === 0 ? 0 : Math.max(0, (km - part.fromKm) / length);
  return part.from + (part.to - part.from) * share;
}
