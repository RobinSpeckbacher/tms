import dayjs from "dayjs";
import { z } from "zod";
import type { SendungInput } from "@/hooks/useSendungen";
import {
  calculateLoadingMeters,
  packagingUnitOptions,
} from "@/lib/packagingUnits";

/* ── What the model fills in ───────────────────────────────────────── */
const text = (description: string) =>
  z.string().nullable().describe(description);
const number = (description: string) =>
  z.number().nullable().describe(description);

export const auftragEntwurfSchema = z.object({
  referenz: text("Auftrags- oder Referenznummer des Kunden, unverändert"),
  kunde_name: text(
    "Firmenname des Auftraggebers (wer den Transport bezahlt), nicht des Empfängers",
  ),
  lade_adresse: text("Straße und Hausnummer der Ladestelle"),
  lade_plz: text("PLZ der Ladestelle"),
  lade_ort: text("Ort der Ladestelle"),
  lade_land: text("Ländercode der Ladestelle, ISO 3166-1 alpha-2, z.B. AT"),
  entlade_adresse: text("Straße und Hausnummer der Entladestelle"),
  entlade_plz: text("PLZ der Entladestelle"),
  entlade_ort: text("Ort der Entladestelle"),
  entlade_land: text("Ländercode der Entladestelle, ISO 3166-1 alpha-2"),
  ladedatum: text("YYYY-MM-DD"),
  ladezeit: text("HH:mm, bei einem Zeitfenster der Beginn"),
  entladedatum: text("YYYY-MM-DD"),
  entladezeit: text("HH:mm, bei einem Zeitfenster das Ende"),
  gewicht: number("Bruttogewicht gesamt in kg (Tonnen umrechnen)"),
  packungseinheit: z
    .enum(["europalette", "industriepalette", "gitterbox", "colli", "sonstige"])
    .nullable(),
  anzahl: number("Anzahl der Packstücke"),
  lademeter: number("Nur wenn ausdrücklich angegeben"),
  verkaufspreis: number("Frachtpreis netto in Euro"),
  hinweise: z
    .array(z.string())
    .describe(
      "Kurze Hinweise für den Disponenten: Unklarheiten, Annahmen und Angaben ohne eigenes Feld (z.B. Gefahrgut, Hebebühne, Zeitfenster)",
    ),
  ersetzt_entwurf_id: text(
    "entwurf_id des früheren Entwurfs, wenn dieser korrigiert wird, sonst null",
  ),
});

export type AuftragEntwurf = z.infer<typeof auftragEntwurfSchema>;

/* ── Editable form values ──────────────────────────────────────────── */
export interface AuftragFormValues {
  referenz: string;
  lade_adresse: string;
  lade_plz: string;
  lade_ort: string;
  lade_land: string;
  entlade_adresse: string;
  entlade_plz: string;
  entlade_ort: string;
  entlade_land: string;
  ladedatum: string;
  ladezeit: string;
  entladedatum: string;
  entladezeit: string;
  gewicht: string;
  packungseinheit: string;
  anzahl: string;
  lademeter: string;
  verkaufspreis: string;
}

function toDate(value: string | null): string {
  if (value == null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  // dayjs rolls 2026-02-30 over to March, so compare after formatting.
  return dayjs(value).format("YYYY-MM-DD") === value ? value : "";
}

function toTime(value: string | null): string {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(value ?? "");
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : "";
}

function toNumberText(value: number | null): string {
  return value != null && Number.isFinite(value) && value >= 0
    ? String(value)
    : "";
}

/** Values the model got wrong become empty, so the user has to fill them in. */
export function entwurfToFormValues(entwurf: AuftragEntwurf): AuftragFormValues {
  const trim = (value: string | null) => value?.trim() ?? "";
  const packungseinheit = entwurf.packungseinheit ?? "sonstige";
  const anzahl = toNumberText(
    entwurf.anzahl == null ? null : Math.round(entwurf.anzahl),
  );

  return {
    referenz: trim(entwurf.referenz),
    lade_adresse: trim(entwurf.lade_adresse),
    lade_plz: trim(entwurf.lade_plz),
    lade_ort: trim(entwurf.lade_ort),
    lade_land: trim(entwurf.lade_land).toUpperCase(),
    entlade_adresse: trim(entwurf.entlade_adresse),
    entlade_plz: trim(entwurf.entlade_plz),
    entlade_ort: trim(entwurf.entlade_ort),
    entlade_land: trim(entwurf.entlade_land).toUpperCase(),
    ladedatum: toDate(entwurf.ladedatum),
    ladezeit: toTime(entwurf.ladezeit),
    entladedatum: toDate(entwurf.entladedatum),
    entladezeit: toTime(entwurf.entladezeit),
    gewicht: toNumberText(entwurf.gewicht),
    packungseinheit: packagingUnitOptions.some(
      (o) => o.value === packungseinheit,
    )
      ? packungseinheit
      : "sonstige",
    anzahl,
    lademeter:
      toNumberText(entwurf.lademeter) ||
      calculateLoadingMeters(packungseinheit, anzahl),
    verkaufspreis: toNumberText(entwurf.verkaufspreis),
  };
}

const REQUIRED: [keyof AuftragFormValues, string][] = [
  ["referenz", "Referenz"],
  ["lade_plz", "Lade-PLZ"],
  ["lade_ort", "Ladeort"],
  ["lade_land", "Lade-Land"],
  ["entlade_plz", "Entlade-PLZ"],
  ["entlade_ort", "Entladeort"],
  ["entlade_land", "Entlade-Land"],
  ["ladedatum", "Ladedatum"],
  ["entladedatum", "Entladedatum"],
];

export function validateAuftrag(values: AuftragFormValues): string[] {
  const problems = REQUIRED.filter(([key]) => values[key].trim() === "").map(
    ([, label]) => `${label} fehlt`,
  );
  if (
    values.ladedatum !== "" &&
    values.entladedatum !== "" &&
    values.entladedatum < values.ladedatum
  ) {
    problems.push("Entladedatum liegt vor dem Ladedatum");
  }
  return problems;
}

export function formValuesToSendung(
  values: AuftragFormValues,
  kundeId: string | null,
): SendungInput {
  const textOrNull = (value: string) => value.trim() || null;
  const numberOrNull = (value: string) =>
    value.trim() === "" ? null : Number(value);

  return {
    referenz: values.referenz.trim(),
    kunde_id: kundeId,
    lade_plz: textOrNull(values.lade_plz),
    lade_ort: values.lade_ort.trim(),
    lade_adresse: textOrNull(values.lade_adresse),
    lade_land: textOrNull(values.lade_land),
    entlade_plz: textOrNull(values.entlade_plz),
    entlade_ort: values.entlade_ort.trim(),
    entlade_adresse: textOrNull(values.entlade_adresse),
    entlade_land: textOrNull(values.entlade_land),
    ladedatum: values.ladedatum,
    ladezeit: textOrNull(values.ladezeit),
    entladedatum: values.entladedatum,
    entladezeit: textOrNull(values.entladezeit),
    gewicht: numberOrNull(values.gewicht),
    packungseinheit: textOrNull(values.packungseinheit),
    anzahl: numberOrNull(values.anzahl),
    lademeter: numberOrNull(values.lademeter),
    verkaufspreis: numberOrNull(values.verkaufspreis),
  };
}

/* ── Customer matching ─────────────────────────────────────────────── */
const LEGAL_FORMS =
  /\b(gesellschaft|gmbh|ges\.?\s?m\.?\s?b\.?\s?h|mbh|ag|kg|og|ohg|ug|se|e\.?\s?u|co|s\.?r\.?l|s\.?p\.?a|ltd|inc)\b\.?/gi;

/** Company name without legal form and punctuation, for comparing. */
export function normalizeFirmenname(name: string): string {
  return name
    .replace(LEGAL_FORMS, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}
