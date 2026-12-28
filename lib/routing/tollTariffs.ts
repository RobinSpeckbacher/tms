/**
 * Toll database of the planner. One vehicle class: articulated truck of 40 t,
 * 5 axles, Euro VI, CO2 class 1. All amounts in euros without VAT.
 *
 * Checked in December 2026 against
 * - GO-Maut tariffs 2026 and 2027 (go-maut.at, PDF "Streckenmaut")
 * - Toll Collect, "Mautsätze pro Kilometer seit 1. Juli 2024"
 *
 * The assistant's toll document (lib/ai/standard/maut.ts) is generated from
 * this file, so both always state the same amounts.
 */
export const TOLL_VEHICLE =
  "Sattelzug 40 t, 5 Achsen, Euro VI, CO₂-Emissionsklasse 1";

export interface CountryTariff {
  country: string;
  name: string;
  /** Roads with toll, as written in OpenStreetMap. */
  roadPattern: RegExp;
  roads: string;
  /** Newest first. */
  rates: { validFrom: string; perKm: number }[];
}

export const COUNTRY_TARIFFS: CountryTariff[] = [
  {
    country: "AT",
    name: "Österreich (GO-Maut)",
    roadPattern: /^[AS] ?\d+$/,
    roads: "alle Autobahnen (A) und Schnellstraßen (S)",
    rates: [
      { validFrom: "2027-01-01", perKm: 0.5927 },
      { validFrom: "2026-01-01", perKm: 0.5724 },
    ],
  },
  {
    country: "DE",
    name: "Deutschland (Toll Collect)",
    roadPattern: /^[AB] ?\d+[a-z]?$/,
    roads: "alle Autobahnen (A) und Bundesstraßen (B), auch innerorts",
    rates: [{ validFrom: "2024-07-01", perKm: 0.348 }],
  },
];

export interface TollSection {
  id: string;
  name: string;
  country: string;
  road: string;
  between: string;
  km: number;
  /** West, south, east, north. Together with the road it finds the section. */
  bounds: [number, number, number, number];
  /** Where the map shows the toll. */
  marker: [number, number];
  /** Newest first. Whole section, daytime. */
  rates: { validFrom: string; amount: number; nightAmount?: number }[];
}

/** Sections with their own tariff instead of the rate per kilometre. */
export const TOLL_SECTIONS: TollSection[] = [
  {
    id: "a9-bosruck",
    name: "A9 Bosrucktunnel",
    country: "AT",
    road: "A9",
    between: "Spital/Pyhrn – Ardning",
    km: 10,
    bounds: [14.25, 47.575, 14.42, 47.67],
    marker: [14.331, 47.636],
    rates: [
      { validFrom: "2027-01-01", amount: 11.95 },
      { validFrom: "2026-01-01", amount: 11.54 },
    ],
  },
  {
    id: "a9-gleinalm",
    name: "A9 Gleinalmtunnel",
    country: "AT",
    road: "A9",
    between: "St. Michael – Übelbach",
    km: 25,
    bounds: [14.98, 47.21, 15.27, 47.35],
    marker: [15.05, 47.28],
    rates: [
      { validFrom: "2027-01-01", amount: 29.11 },
      { validFrom: "2026-01-01", amount: 28.11 },
    ],
  },
  {
    id: "a10-tauern",
    name: "A10 Tauern- und Katschbergtunnel",
    country: "AT",
    road: "A10",
    between: "Flachau – Rennweg",
    km: 47,
    bounds: [13.3, 47.015, 13.7, 47.37],
    marker: [13.41, 47.25],
    rates: [
      { validFrom: "2027-01-01", amount: 51.52 },
      { validFrom: "2026-01-01", amount: 49.74 },
    ],
  },
  {
    id: "a11-karawanken",
    name: "A11 Karawankentunnel",
    country: "AT",
    road: "A11",
    between: "St. Jakob/Rosental – Staatsgrenze",
    km: 10,
    bounds: [13.9, 46.4, 14.1, 46.565],
    marker: [14.024, 46.519],
    rates: [
      { validFrom: "2027-01-01", amount: 21.66 },
      { validFrom: "2026-01-01", amount: 20.91 },
    ],
  },
  {
    id: "a13-brenner",
    name: "A13 Brenner Autobahn",
    country: "AT",
    road: "A13",
    between: "Knoten Innsbruck-Amras – Staatsgrenze Brenner",
    km: 35,
    bounds: [11.3, 46.9, 11.6, 47.3],
    marker: [11.45, 47.12],
    rates: [
      { validFrom: "2027-01-01", amount: 59.7, nightAmount: 114.29 },
      { validFrom: "2026-01-01", amount: 57.65, nightAmount: 110.34 },
    ],
  },
  {
    id: "s16-arlberg",
    name: "S16 Arlbergtunnel",
    country: "AT",
    road: "S16",
    between: "St. Anton am Arlberg – Langen am Arlberg",
    km: 16,
    bounds: [10.09, 47.08, 10.3, 47.17],
    marker: [10.2, 47.13],
    rates: [
      { validFrom: "2027-01-01", amount: 22.19 },
      { validFrom: "2026-01-01", amount: 21.43 },
    ],
  },
  {
    id: "a12-unterinntal",
    name: "A12 Inntal Autobahn (Zuschlag)",
    country: "AT",
    road: "A12",
    between: "Staatsgrenze Kufstein – Knoten Innsbruck-Amras",
    km: 75,
    bounds: [11.42, 47.2, 12.25, 47.65],
    marker: [11.86, 47.42],
    rates: [
      { validFrom: "2027-01-01", amount: 53.58 },
      { validFrom: "2026-01-01", amount: 51.71 },
    ],
  },
];

/** The rate valid on a date, or null before the oldest one. */
export function getRate<T extends { validFrom: string }>(
  rates: T[],
  date: string,
): T | null {
  return rates.find((rate) => rate.validFrom <= date) ?? null;
}
