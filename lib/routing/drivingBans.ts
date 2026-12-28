import type { TimelinePart } from "./timeline";
import type { CountrySpan } from "./types";

/**
 * Driving bans for trucks over 7.5 t. Checked in December 2026 against
 * - Austria: § 42 StVO 1960 (paragraphs 1, 2, 6, 8)
 * - Germany: § 30 (3) and (4) StVO, § 1 Ferienreiseverordnung
 * Exceptions (fresh food, combined transport and others) are not considered.
 */
export interface DrivingBan {
  country: "AT" | "DE";
  /** "2027-01-01" */
  day: string;
  reason: string;
  /** Minutes of that day */
  from: number;
  to: number;
  /** Not valid everywhere: only in some states or on listed motorways. */
  limitedTo?: string;
}

export interface BanConflict extends DrivingBan {
  /** Driving time inside the ban, minutes since midnight of the start day. */
  drivingFrom: number;
  drivingTo: number;
}

const DAY = 1440;

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Gregorian Easter Sunday (Meeus/Jones/Butcher). */
export function getEaster(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${year}-${pad(Math.floor(f / 31))}-${pad((f % 31) + 1)}`;
}

interface Holiday {
  name: string;
  limitedTo?: string;
}

const CORPUS_CHRISTI_STATES = "BW, BY, HE, NW, RP, SL";
const ALL_SAINTS_STATES = "BW, BY, NW, RP, SL";
const REFORMATION_STATES = "BB, HB, HH, MV, NI, SN, ST, SH, TH";

export function getHoliday(country: "AT" | "DE", iso: string): Holiday | null {
  const easter = getEaster(Number(iso.slice(0, 4)));
  const movable: Record<string, Holiday> = {
    [addDays(easter, 1)]: { name: "Ostermontag" },
    [addDays(easter, 39)]: { name: "Christi Himmelfahrt" },
    [addDays(easter, 50)]: { name: "Pfingstmontag" },
    [addDays(easter, 60)]: {
      name: "Fronleichnam",
      ...(country === "DE" && { limitedTo: CORPUS_CHRISTI_STATES }),
    },
    ...(country === "DE" && { [addDays(easter, -2)]: { name: "Karfreitag" } }),
  };
  const fixed: Record<string, Holiday> = {
    "01-01": { name: "Neujahr" },
    "05-01": { name: country === "AT" ? "Staatsfeiertag" : "Tag der Arbeit" },
    "11-01": {
      name: "Allerheiligen",
      ...(country === "DE" && { limitedTo: ALL_SAINTS_STATES }),
    },
    "12-25": { name: country === "AT" ? "Christtag" : "1. Weihnachtstag" },
    "12-26": { name: country === "AT" ? "Stefanitag" : "2. Weihnachtstag" },
    ...(country === "AT"
      ? {
          "01-06": { name: "Heilige Drei Könige" },
          "08-15": { name: "Mariä Himmelfahrt" },
          "10-26": { name: "Nationalfeiertag" },
          "12-08": { name: "Mariä Empfängnis" },
        }
      : {
          "10-03": { name: "Tag der Deutschen Einheit" },
          "10-31": { name: "Reformationstag", limitedTo: REFORMATION_STATES },
        }),
  };
  return movable[iso] ?? fixed[iso.slice(5)] ?? null;
}

export function getBans(country: "AT" | "DE", day: string): DrivingBan[] {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const holiday = getHoliday(country, day);
  const bans: DrivingBan[] = [];
  if (weekday === 0)
    bans.push({ country, day, reason: "Sonntag", from: 0, to: 22 * 60 });
  else if (holiday !== null)
    bans.push({
      country,
      day,
      reason: holiday.name,
      from: 0,
      to: 22 * 60,
      limitedTo: holiday.limitedTo,
    });
  if (weekday === 6 && country === "AT")
    bans.push({ country, day, reason: "Samstag", from: 15 * 60, to: DAY });
  if (weekday === 6 && country === "DE" && /-0[78]-/.test(day))
    bans.push({
      country,
      day,
      reason: "Ferienreiseverordnung",
      from: 7 * 60,
      to: 20 * 60,
      limitedTo: "bestimmte Autobahnabschnitte",
    });
  return bans;
}

/** Driving parts per country; parts abroad are left out. */
function getDrivesByCountry(parts: TimelinePart[], countries: CountrySpan[]) {
  return parts.flatMap((part) => {
    if (part.kind !== "drive") return [];
    const minute = (km: number) =>
      part.from +
      ((part.to - part.from) * (km - part.fromKm)) /
        Math.max(1e-9, part.toKm - part.fromKm);
    return countries.flatMap(({ country, fromKm, toKm }) => {
      const [start, end] = [Math.max(fromKm, part.fromKm), Math.min(toKm, part.toKm)];
      return (country !== "AT" && country !== "DE") || end <= start
        ? []
        : [{ country, from: minute(start), to: minute(end) } as const];
    });
  });
}

/** Bans during which the truck would be driving in the country. */
export function findBanConflicts(
  parts: TimelinePart[],
  countries: CountrySpan[],
  date: string,
): BanConflict[] {
  const conflicts = new Map<string, BanConflict>();
  for (const drive of getDrivesByCountry(parts, countries)) {
    const lastDay = Math.floor(drive.to / DAY);
    for (let index = Math.floor(drive.from / DAY); index <= lastDay; index++) {
      for (const ban of getBans(drive.country, addDays(date, index))) {
        const from = Math.max(drive.from, index * DAY + ban.from);
        const to = Math.min(drive.to, index * DAY + ban.to);
        if (to - from < 1) continue;
        const key = `${ban.country}|${ban.day}|${ban.reason}`;
        const known = conflicts.get(key);
        conflicts.set(key, {
          ...ban,
          drivingFrom: Math.min(from, known?.drivingFrom ?? Infinity),
          drivingTo: Math.max(to, known?.drivingTo ?? -Infinity),
        });
      }
    }
  }
  return [...conflicts.values()].sort((a, b) => a.drivingFrom - b.drivingFrom);
}

/** Minutes driven in Austria between 22:00 and 5:00. */
export function getAustrianNightMinutes(
  parts: TimelinePart[],
  countries: CountrySpan[],
): number {
  let minutes = 0;
  for (const { country, from, to } of getDrivesByCountry(parts, countries)) {
    if (country !== "AT") continue;
    for (let day = Math.floor(from / DAY) - 1; day <= Math.floor(to / DAY); day++) {
      const night = day * DAY + 22 * 60;
      minutes += Math.max(0, Math.min(to, night + 7 * 60) - Math.max(from, night));
    }
  }
  return minutes;
}

/** Next ban that starts after a minute, within two days. For the way back. */
export function findNextBan(
  country: "AT" | "DE",
  minute: number,
  date: string,
): DrivingBan | null {
  const first = Math.floor(minute / DAY);
  for (let index = first; index <= first + 2; index++) {
    const ban = getBans(country, addDays(date, index)).find(
      (b) =>
        b.limitedTo === undefined &&
        index * DAY + b.to > minute &&
        index * DAY + b.from < minute + 2 * DAY,
    );
    if (ban !== undefined) return ban;
  }
  return null;
}
