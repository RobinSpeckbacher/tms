import { useSyncExternalStore } from "react";

type Listener = () => void;
const TEXT_INTERVAL_MS = 120;

/**
 * Time of the played tour in minutes, null when it is not played. Kept outside
 * of React: the map follows every frame, texts only a few times per second.
 */
export function createTripClock() {
  let minute: number | null = null;
  let shown: number | null = null;
  let shownAt = 0;
  const frame = new Set<Listener>();
  const text = new Set<Listener>();
  const add = (set: Set<Listener>) => (listener: Listener) => {
    set.add(listener);
    return () => void set.delete(listener);
  };
  return {
    get: () => minute,
    getShown: () => shown,
    /** `isFrame`: one of many small steps, texts may skip it. */
    set(value: number | null, isFrame = false) {
      minute = value;
      for (const listener of frame) listener();
      const now = performance.now();
      if (isFrame && now - shownAt < TEXT_INTERVAL_MS) return;
      shownAt = now;
      shown = value;
      for (const listener of text) listener();
    },
    onFrame: add(frame),
    onText: add(text),
  };
}

export type TripClock = ReturnType<typeof createTripClock>;

export const useShownMinute = (clock: TripClock) =>
  useSyncExternalStore(clock.onText, clock.getShown, () => null);
