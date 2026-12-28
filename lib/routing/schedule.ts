import { DRIVING_RULES, type DrivingRules } from "./config";
import type { Stop } from "./types";

export interface ScheduleEntry {
  /** Minutes since midnight of the tour's start day. */
  arrival: number;
  waitingMinutes: number;
  departure: number;
  /** Breaks taken on the way to this stop. */
  breakMinutes: number;
  lateMinutes: number;
}

export interface Schedule {
  entries: ScheduleEntry[];
  drivingMinutes: number;
  breakMinutes: number;
  waitingMinutes: number;
  drivingStatus: "ok" | "warning" | "exceeded";
}

export type ScheduleStop = Pick<
  Stop,
  "day" | "windowFrom" | "windowTo" | "serviceMinutes"
>;

export function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  return match === null ? null : Number(match[1]) * 60 + Number(match[2]);
}

/** "15:28", or "15:28 (+1 Tag)" after midnight. */
export function formatClock(minutes: number): string {
  const total = Math.round(minutes);
  const day = Math.floor(total / 1440);
  const rest = total - day * 1440;
  const time = `${String(Math.floor(rest / 60)).padStart(2, "0")}:${String(rest % 60).padStart(2, "0")}`;
  return day === 0 ? time : `${time} (+${day} ${day === 1 ? "Tag" : "Tage"})`;
}

/**
 * Arrival and departure per stop. A break is due after the permitted driving
 * time; waiting and loading are not counted as a break, which is the cautious
 * assumption. Daily rest is not planned: a tour above the daily limit is only
 * flagged.
 */
export function computeSchedule(
  startMinutes: number,
  stops: ScheduleStop[],
  legSeconds: number[],
  rules: DrivingRules = DRIVING_RULES,
): Schedule {
  let clock = startMinutes;
  let sinceBreak = 0;
  let drivingMinutes = 0;
  let totalBreaks = 0;
  let totalWaiting = 0;

  const entries = stops.map((stop, index) => {
    let breakMinutes = 0;
    let remaining = index === 0 ? 0 : (legSeconds[index - 1] ?? 0) / 60;
    drivingMinutes += remaining;
    while (remaining > 0) {
      if (sinceBreak >= rules.maxDrivingBeforeBreak) {
        breakMinutes += rules.breakMinutes;
        clock += rules.breakMinutes;
        sinceBreak = 0;
      }
      const drive = Math.min(remaining, rules.maxDrivingBeforeBreak - sinceBreak);
      clock += drive;
      sinceBreak += drive;
      remaining -= drive;
    }

    const arrival = clock;
    const from = parseTime(stop.windowFrom);
    const to = parseTime(stop.windowTo);
    const offset = stop.day * 1440;
    const waitingMinutes =
      from === null ? 0 : Math.max(0, from + offset - arrival);
    const lateMinutes =
      to === null ? 0 : Math.max(0, Math.ceil(arrival - to - offset));
    clock = arrival + waitingMinutes + stop.serviceMinutes;
    totalBreaks += breakMinutes;
    totalWaiting += waitingMinutes;
    return { arrival, waitingMinutes, departure: clock, breakMinutes, lateMinutes };
  });

  return {
    entries,
    drivingMinutes,
    breakMinutes: totalBreaks,
    waitingMinutes: totalWaiting,
    drivingStatus:
      drivingMinutes > rules.dailyDrivingLimit
        ? "exceeded"
        : drivingMinutes >= rules.dailyDrivingWarning
          ? "warning"
          : "ok",
  };
}
