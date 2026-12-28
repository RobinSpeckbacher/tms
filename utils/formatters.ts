export function hasText(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function formatEuro(value: number | null | undefined): string {
  if (value == null) return "—";
  return value.toLocaleString("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  });
}

/** Formats kilograms, switching to tonnes from 1000 kg. */
export function formatWeight(kg: number | null | undefined): string {
  if (kg == null) return "—";
  return kg >= 1000
    ? `${(kg / 1000).toFixed(kg % 1000 === 0 ? 0 : 1)} t`
    : `${kg} kg`;
}
