import type { Coord } from "./types";

type Point = [number, number];

/** Route with the kilometre of each of its points. */
export interface RouteLine {
  points: Point[];
  km: number[];
  totalKm: number;
}

const RAD = Math.PI / 180;

export function distanceKm([lon1, lat1]: Point, [lon2, lat2]: Point): number {
  const x = (lon2 - lon1) * Math.cos(((lat1 + lat2) / 2) * RAD);
  return Math.hypot(x, lat2 - lat1) * 111.32;
}

/** The kilometres are scaled to the driven distance, as the line is simplified. */
export function createRouteLine(points: Point[], totalKm?: number): RouteLine {
  const km = [0];
  for (let i = 1; i < points.length; i++)
    km.push(km[i - 1] + distanceKm(points[i - 1], points[i]));
  const length = km[km.length - 1];
  const factor = totalKm === undefined || length === 0 ? 1 : totalKm / length;
  return {
    points,
    km: km.map((value) => value * factor),
    totalKm: totalKm ?? length,
  };
}

export function pointAtKm(
  { points, km }: RouteLine,
  target: number,
): { position: Point; bearing: number } {
  // Binary search: called for every frame while the tour is played.
  let low = 0;
  let high = km.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (km[middle] <= target) low = middle;
    else high = middle;
  }
  const [a, b] = [points[low], points[Math.min(low + 1, points.length - 1)]];
  const length = km[Math.min(low + 1, km.length - 1)] - km[low];
  const share =
    length <= 0 ? 0 : Math.min(1, Math.max(0, (target - km[low]) / length));
  return {
    position: [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share],
    bearing:
      (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) %
      360,
  };
}

export interface Projection {
  km: number;
  offKm: number;
  /** The point is on the right in driving direction. */
  isRight: boolean;
}

function projectToSegments(
  { points, km }: RouteLine,
  { lon, lat }: Coord,
  onSegment: (projection: Projection) => void,
) {
  const scale = Math.cos(lat * RAD);
  for (let i = 1; i < points.length; i++) {
    // The point is the origin here.
    const [ax, ay] = [(points[i - 1][0] - lon) * scale, points[i - 1][1] - lat];
    const [bx, by] = [(points[i][0] - lon) * scale, points[i][1] - lat];
    const [dx, dy] = [bx - ax, by - ay];
    const square = dx * dx + dy * dy;
    const share =
      square === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / square));
    onSegment({
      km: km[i - 1] + (km[i] - km[i - 1]) * share,
      offKm: Math.hypot(ax + dx * share, ay + dy * share) * 111.32,
      isRight: ax * dy - ay * dx <= 0,
    });
  }
}

/** Nearest place on the route. */
export function projectToLine(line: RouteLine, coord: Coord): Projection {
  let best: Projection = { km: 0, offKm: Infinity, isRight: true };
  projectToSegments(line, coord, (projection) => {
    if (projection.offKm < best.offKm) best = projection;
  });
  return best;
}

/** Every time the route passes a place, for example on the way there and back. */
export function findPasses(
  line: RouteLine,
  coord: Coord,
  maxOffKm: number,
): Projection[] {
  const passes: Projection[] = [];
  let lastKm = -Infinity;
  projectToSegments(line, coord, (projection) => {
    if (projection.offKm > maxOffKm) return;
    const isSamePass = projection.km - lastKm < maxOffKm * 2;
    lastKm = projection.km;
    if (!isSamePass) passes.push(projection);
    else if (projection.offKm < passes[passes.length - 1].offKm)
      passes[passes.length - 1] = projection;
  });
  return passes;
}
