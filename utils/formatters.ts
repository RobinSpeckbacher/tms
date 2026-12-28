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

/** 1234.5 → "1.234,50" */
export function formatDecimal(value: number, digits = 2): string {
  // Creating the format takes much longer than using it.
  let format = decimalFormats.get(digits);
  if (format === undefined) {
    format = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    decimalFormats.set(digits, format);
  }
  return format.format(value);
}
const decimalFormats = new Map<number, Intl.NumberFormat>();

/** 403 → "6 h 43 min" */
export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  return hours === 0 ? `${total} min` : `${hours} h ${total % 60} min`;
}

/** "2026-12-31" → "31.12.2026" */
export function formatDate(iso: string): string {
  return iso.slice(0, 10).split("-").reverse().join(".");
}
