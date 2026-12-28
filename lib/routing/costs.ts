export interface CostInput {
  km: number | null;
  pricePerKm: number | null;
  fixedCosts: number | null;
  toll: number | null;
}

export interface Costs {
  distanceCosts: number | null;
  /** null as long as a value is missing. */
  total: number | null;
}

export function computeCosts({
  km,
  pricePerKm,
  fixedCosts,
  toll,
}: CostInput): Costs {
  const distanceCosts =
    km === null || pricePerKm === null ? null : km * pricePerKm;
  return {
    distanceCosts,
    total:
      distanceCosts === null || fixedCosts === null || toll === null
        ? null
        : distanceCosts + fixedCosts + toll,
  };
}

/** Reads "1.234,56". Returns null for an empty or invalid value. */
export function parseGermanNumber(value: string): number | null {
  const clean = value.trim();
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/.test(clean)) return null;
  return Number(clean.replaceAll(".", "").replace(",", "."));
}
