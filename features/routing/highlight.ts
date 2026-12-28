import { useSyncExternalStore } from "react";

/**
 * Stop that is pointed at in the list. A store of its own, so that only the
 * pin is rendered and not the whole planner with every mouse movement.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

export function setHighlightedStop(id: string | null) {
  if (id === current) return;
  current = id;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useIsHighlighted = (id: string) =>
  useSyncExternalStore(
    subscribe,
    () => current === id,
    () => false,
  );
