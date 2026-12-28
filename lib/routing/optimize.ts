import { ROUTING_CONFIG } from "./config";
import { computeSchedule } from "./schedule";
import type { Stop } from "./types";

/** Lower is better: first avoid delays, then save driving time. */
type Score = [late: number, seconds: number];
const isBetter = (a: Score, b: Score) =>
  a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1] - 1e-6;

/**
 * Best order of the stops as a list of indices. Start and end keep their
 * place, a shipment is always loaded before it is unloaded.
 *
 * `durations[i][j]` is the driving time in seconds from stop i to stop j.
 */
export function optimizeOrder(
  stops: Stop[],
  durations: number[][],
  startMinutes: number,
): number[] {
  const all = stops.map((_, i) => i);
  const start = all.filter((i) => stops[i].type === "start");
  const end = all.filter((i) => stops[i].type === "end");
  const movable = all.filter((i) => !start.includes(i) && !end.includes(i));
  if (movable.length < 2) return all;

  /** Stop that has to come before this one. */
  const loadOf = all.map((i) =>
    stops[i].type === "unload" && stops[i].sendungId !== null
      ? all.findIndex(
          (j) => stops[j].type === "load" && stops[j].sendungId === stops[i].sendungId,
        )
      : -1,
  );
  const isValid = (order: number[]) => {
    const position = new Map(order.map((stop, index) => [stop, index]));
    return order.every(
      (stop, index) => (position.get(loadOf[stop]) ?? -1) < index,
    );
  };
  const score = (order: number[]): Score => {
    const full = [...start, ...order, ...end];
    const legs = full.slice(1).map((to, i) => durations[full[i]][to]);
    const { entries } = computeSchedule(
      startMinutes,
      full.map((i) => stops[i]),
      legs,
    );
    return [
      entries.reduce((sum, entry) => sum + entry.lateMinutes, 0),
      legs.reduce((sum, seconds) => sum + seconds, 0),
    ];
  };

  // The current order is the one to beat, so the result is never worse.
  let best = movable;
  let bestScore: Score = isValid(movable) ? score(movable) : [Infinity, Infinity];
  const consider = (order: number[]) => {
    const candidate = score(order);
    if (!isBetter(candidate, bestScore)) return false;
    best = order;
    bestScore = candidate;
    return true;
  };

  if (movable.length <= ROUTING_CONFIG.exactOptimizationLimit) {
    const visit = (order: number[], rest: number[]) => {
      if (rest.length === 0) {
        consider(order);
        return;
      }
      for (const next of rest) {
        if (rest.includes(loadOf[next])) continue;
        visit([...order, next], rest.filter((i) => i !== next));
      }
    };
    visit([], movable);
  } else {
    consider(insertAll(movable, loadOf, score));
    improve();
  }
  return [...start, ...best, ...end];

  /** 2-opt plus moving single stops, until nothing improves any more. */
  function improve() {
    let isImproved = true;
    for (let round = 0; isImproved && round < 20; round++) {
      isImproved = false;
      for (let i = 0; i < movable.length; i++) {
        for (let j = 0; j < movable.length; j++) {
          if (i === j) continue;
          const moved = best.toSpliced(i, 1).toSpliced(j, 0, best[i]);
          if (isValid(moved) && consider(moved)) isImproved = true;
          if (j <= i) continue;
          const reversed = [
            ...best.slice(0, i),
            ...best.slice(i, j + 1).reverse(),
            ...best.slice(j + 1),
          ];
          if (isValid(reversed) && consider(reversed)) isImproved = true;
        }
      }
    }
  }
}

/** Builds an order by putting each shipment where it costs the least. */
function insertAll(
  movable: number[],
  loadOf: number[],
  score: (order: number[]) => Score,
): number[] {
  const unloadOf = (load: number) => movable.find((i) => loadOf[i] === load);
  let order: number[] = [];
  for (const stop of movable) {
    if (order.includes(stop) || movable.includes(loadOf[stop])) continue;
    const unload = unloadOf(stop);
    let best: number[] = [];
    let bestScore: Score = [Infinity, Infinity];
    for (let i = 0; i <= order.length; i++) {
      const withLoad = order.toSpliced(i, 0, stop);
      const candidates =
        unload === undefined
          ? [withLoad]
          : withLoad.slice(i).map((_, k) => withLoad.toSpliced(i + 1 + k, 0, unload));
      for (const candidate of candidates) {
        const candidateScore = score(candidate);
        if (!isBetter(candidateScore, bestScore)) continue;
        best = candidate;
        bestScore = candidateScore;
      }
    }
    order = best;
  }
  return order;
}
