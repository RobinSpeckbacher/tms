import dayjs from "dayjs";
import type { VorlageRow } from "@/hooks/useVorlagen";

/**
 * Deterministic reference for a generated shipment:
 * V-{YYYYMMDD}-{first 8 hex chars of the vorlage id, uppercased}
 */
export function buildSendungReferenz(
  loadingDate: string,
  vorlageId: string,
): string {
  return `V-${dayjs(loadingDate).format("YYYYMMDD")}-${vorlageId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

/** Builds the `sendungen` row for a vorlage on a given loading date. */
export function buildSendungFromVorlage(
  vorlage: VorlageRow,
  loadingDate: string,
) {
  return {
    department_id: vorlage.department_id,
    referenz: buildSendungReferenz(loadingDate, vorlage.id),
    vorlage_id: vorlage.id,
    kunde_id: vorlage.kunde_id,
    lade_plz: vorlage.lade_plz,
    lade_ort: vorlage.lade_ort,
    lade_adresse: vorlage.lade_adresse,
    lade_land: vorlage.lade_land,
    entlade_plz: vorlage.entlade_plz,
    entlade_ort: vorlage.entlade_ort,
    entlade_adresse: vorlage.entlade_adresse,
    entlade_land: vorlage.entlade_land,
    ladedatum: loadingDate,
    ladezeit: vorlage.recurrence_time_lade,
    entladedatum: dayjs(loadingDate)
      .add(vorlage.recurrence_offset_days ?? 0, "day")
      .format("YYYY-MM-DD"),
    entladezeit: vorlage.recurrence_time_entlade,
    gewicht: vorlage.gewicht,
    packungseinheit: vorlage.packungseinheit,
    anzahl: vorlage.anzahl,
    lademeter: vorlage.lademeter,
    verkaufspreis: vorlage.verkaufspreis,
    status: "offen",
  };
}
