import type { SendungRow } from "@/hooks/useSendungen";
import type { TruckSendung } from "@/hooks/useTruckSendungen";
import type { Truck } from "@/hooks/useTrucks";

/** A truck of the dashboard with the shipments that were put on it. */
export interface Tour {
  truck: Truck;
  sendungen: SendungRow[];
}

export function buildTours(
  trucks: Truck[],
  sendungen: SendungRow[],
  assignments: TruckSendung[],
): Tour[] {
  const byId = new Map(sendungen.map((s) => [s.id, s]));
  const byTruck = new Map<string, SendungRow[]>();
  for (const { truck_id, sendung_id } of assignments) {
    const sendung = byId.get(sendung_id);
    if (sendung === undefined || sendung.status === "storniert") continue;
    byTruck.set(truck_id, [...(byTruck.get(truck_id) ?? []), sendung]);
  }
  return trucks.map((truck) => ({
    truck,
    sendungen: byTruck.get(truck.id) ?? [],
  }));
}

/** Matches plate, driver, shipment number and places. */
export function matchesSearch({ truck, sendungen }: Tour, query: string) {
  const text = [
    truck.kennzeichen,
    truck.interne_ref,
    truck.fahrer,
    ...sendungen.flatMap((s) => [s.referenz, s.lade_ort, s.entlade_ort]),
  ]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Tours by loading day, earliest first. */
export function groupByDay(tours: Tour[]): [day: string, tours: Tour[]][] {
  const days = new Map<string, Tour[]>();
  for (const tour of tours) {
    const day = tour.truck.ladedatum;
    days.set(day, [...(days.get(day) ?? []), tour]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}

/** "Wien → München", with "+2" for further places in between. */
export function describePlaces(sendungen: SendungRow[]): string {
  if (sendungen.length === 0) return "Noch keine Sendungen";
  const loads = [...new Set(sendungen.map((s) => s.lade_ort))];
  const unloads = [...new Set(sendungen.map((s) => s.entlade_ort))];
  const short = ([first, ...rest]: string[]) =>
    rest.length === 0 ? first : `${first} +${rest.length}`;
  return `${short(loads)} → ${short(unloads)}`;
}
