import type { RoadSegment } from "./types";
import {
  COUNTRY_TARIFFS,
  getRate,
  TOLL_SECTIONS,
  type TollSection,
} from "./tollTariffs";

export interface TollItem {
  id: string;
  label: string;
  km: number;
  amount: number;
  section: TollSection | null;
}

export interface TollEstimate {
  total: number;
  items: TollItem[];
  /** Parts of the route with toll, for the map. */
  lines: [number, number][][];
  /** Countries on the route without a tariff in the database. */
  missingCountries: string[];
}

const normalize = (road: string) => road.replaceAll(" ", "");

function isInside(
  [lon, lat]: [number, number],
  [west, south, east, north]: TollSection["bounds"],
) {
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

/**
 * Toll for the route on a date, or null if no tariff is known for that date.
 * Daytime tariff. An estimate: kilometres come from the map, not from the
 * official toll sections.
 */
export function estimateToll(
  roads: RoadSegment[],
  date: string,
): TollEstimate | null {
  const byCountry = new Map<string, number>();
  const bySection = new Map<TollSection, number>();
  const missing = new Set<string>();
  const lines: [number, number][][] = [];

  for (const segment of roads) {
    const tariff = COUNTRY_TARIFFS.find((t) => t.country === segment.country);
    if (tariff === undefined) {
      missing.add(segment.country);
      continue;
    }
    if (!tariff.roadPattern.test(segment.road)) continue;
    lines.push(segment.coordinates);

    // A long stretch can contain a special section: split it by its points.
    const sections = TOLL_SECTIONS.filter(
      (s) => s.country === segment.country && s.road === normalize(segment.road),
    );
    const total = pathLength(segment.coordinates);
    let normalKm = segment.km;
    for (const section of sections) {
      let inside = 0;
      for (let i = 1; i < segment.coordinates.length; i++) {
        const [a, b] = [segment.coordinates[i - 1], segment.coordinates[i]];
        const middle: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (isInside(middle, section.bounds)) inside += pathLength([a, b]);
      }
      if (inside === 0 || total === 0) continue;
      const km = (segment.km * inside) / total;
      bySection.set(section, (bySection.get(section) ?? 0) + km);
      normalKm -= km;
    }
    byCountry.set(
      segment.country,
      (byCountry.get(segment.country) ?? 0) + Math.max(0, normalKm),
    );
  }

  const items: TollItem[] = [];
  for (const [country, km] of byCountry) {
    const tariff = COUNTRY_TARIFFS.find((t) => t.country === country)!;
    const rate = getRate(tariff.rates, date);
    if (rate === null) return null;
    if (km < 0.05) continue;
    items.push({
      id: country,
      label: tariff.name,
      km,
      amount: km * rate.perKm,
      section: null,
    });
  }
  for (const [section, km] of bySection) {
    const rate = getRate(section.rates, date);
    if (rate === null) return null;
    items.push({
      id: section.id,
      label: section.name,
      km,
      // Charged by distance, so that a partly used section costs its share.
      amount: (km / section.km) * rate.amount,
      section,
    });
  }
  return {
    total: items.reduce((sum, item) => sum + item.amount, 0),
    items,
    lines,
    missingCountries: [...missing],
  };
}

/** Length in arbitrary but consistent units; only used for proportions. */
function pathLength(points: [number, number][]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [lon1, lat1] = points[i - 1];
    const [lon2, lat2] = points[i];
    length += Math.hypot(
      (lon2 - lon1) * Math.cos((lat1 * Math.PI) / 180),
      lat2 - lat1,
    );
  }
  return length;
}
