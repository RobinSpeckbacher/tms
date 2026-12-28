export interface Coord {
  lon: number;
  lat: number;
}

/** Address parts that still have to be turned into a position. */
export interface AddressQuery {
  street: string;
  plz: string;
  city: string;
  country: string;
}

export type StopType = "start" | "load" | "unload" | "end";

export const STOP_TYPE_LABELS: Record<StopType, string> = {
  start: "Start",
  load: "Laden",
  unload: "Entladen",
  end: "Ziel",
};

export interface Stop {
  id: string;
  type: StopType;
  address: string;
  coord: Coord | null;
  /** Address to look up while there is no position yet. */
  lookup: AddressQuery | null;
  /** Only the town was found, not the street. */
  isApproximate: boolean;
  /** Days after the tour's start day that the time window refers to. */
  day: number;
  /** "HH:mm", or "" if open. */
  windowFrom: string;
  windowTo: string;
  serviceMinutes: number;
  sendungId: string | null;
  sendungRef: string | null;
}

export interface GeocodeHit {
  label: string;
  coord: Coord;
  precision: "address" | "street" | "place";
}

export interface RouteLeg {
  /** Metres */
  distance: number;
  /** Seconds, limited to the truck speed */
  duration: number;
}

/** Part of the route on a road that may be subject to toll. */
export interface RoadSegment {
  country: string;
  road: string;
  km: number;
  coordinates: [number, number][];
}

export interface RouteResult {
  distance: number;
  duration: number;
  legs: RouteLeg[];
  geometry: [number, number][];
  roads: RoadSegment[];
}

export type RoutingErrorCode =
  | "NoRoute"
  | "NoSegment"
  | "Unreachable"
  | "InvalidInput";

export interface RoutingErrorBody {
  error: RoutingErrorCode;
  /** Index of the stop that is not on a road. */
  stopIndex?: number;
}

export interface MatrixResult {
  /** Seconds, limited to the truck speed */
  durations: number[][];
}
