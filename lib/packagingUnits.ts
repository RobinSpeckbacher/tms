export const packagingUnitOptions = [
  {
    value: "europalette",
    label: "Europalette (120×80)",
    loadingMetersPerUnit: 0.4,
  },
  {
    value: "industriepalette",
    label: "Industriepalette (120×100)",
    loadingMetersPerUnit: 0.5,
  },
  {
    value: "gitterbox",
    label: "Gitterbox (124×84)",
    loadingMetersPerUnit: 0.4,
  },
  { value: "colli", label: "Colli / Karton", loadingMetersPerUnit: 0 },
  { value: "sonstige", label: "Sonstige", loadingMetersPerUnit: 0 },
] as const;

/** Loading meters as a form value; "" when they cannot be derived. */
export function calculateLoadingMeters(
  packagingUnit: string,
  packageCount: string,
): string {
  const unit = packagingUnitOptions.find((o) => o.value === packagingUnit);
  if (unit == null || unit.loadingMetersPerUnit === 0 || packageCount === "") {
    return "";
  }
  return (unit.loadingMetersPerUnit * Number(packageCount)).toFixed(2);
}
