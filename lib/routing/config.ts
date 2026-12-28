/** Defaults of the planner. All of them are planning aids, not legal advice. */
export const ROUTING_CONFIG = {
  /** Trucks may not drive faster; the public OSRM server uses a car profile. */
  maxSpeedKmh: 80,
  defaultServiceMinutes: 30,
  defaultStartTime: "08:00",
  maxStops: 50,
  /** Farther from the next road than this counts as "not on a road". */
  maxSnapMeters: 1000,
  /** Up to this many stops the best order is computed exactly. */
  exactOptimizationLimit: 8,
} as const;

/** Regulation (EC) No 561/2006, simplified. */
export const DRIVING_RULES = {
  maxDrivingBeforeBreak: 4.5 * 60,
  breakMinutes: 45,
  dailyDrivingWarning: 9 * 60,
  dailyDrivingLimit: 10 * 60,
};
export type DrivingRules = typeof DRIVING_RULES;

export const PROFILE = {
  id: "car-80",
  shortNotice: "PKW-Profil: Höhe und Gewicht werden nicht geprüft",
  notice:
    "PKW-Profil: Höhen- und Gewichtsbeschränkungen werden nicht geprüft. Fahrzeiten sind auf 80 km/h begrenzt.",
} as const;
