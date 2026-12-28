import type { Stop } from "./types";

export interface Goods {
  gewicht: number | null;
  lademeter: number | null;
  anzahl: number | null;
}

export interface LoadState {
  /** Shipments on board */
  count: number;
  kg: number;
  ldm: number;
  pieces: number;
  /** A shipment on board has no weight, so `kg` is too low. */
  isWeightMissing: boolean;
}

/** What is on board after each stop. */
export function computeLoads(
  stops: Pick<Stop, "type" | "sendungId">[],
  goods: Map<string, Goods>,
): LoadState[] {
  const onBoard = new Set<string>();
  return stops.map(({ type, sendungId }) => {
    if (sendungId !== null) {
      if (type === "load") onBoard.add(sendungId);
      if (type === "unload") onBoard.delete(sendungId);
    }
    const items = [...onBoard].flatMap((id) => goods.get(id) ?? []);
    const sum = (key: keyof Goods) =>
      items.reduce((total, item) => total + (item[key] ?? 0), 0);
    return {
      count: onBoard.size,
      kg: sum("gewicht"),
      ldm: sum("lademeter"),
      pieces: sum("anzahl"),
      isWeightMissing: items.some((item) => item.gewicht === null),
    };
  });
}
