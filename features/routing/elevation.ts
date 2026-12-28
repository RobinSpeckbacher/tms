import { createRouteLine, pointAtKm } from "@/lib/routing/geo";
import type { RouteResult } from "@/lib/routing/types";

const TILE_SIZE = 512;
const SAMPLES = 360;

export interface ElevationProfile {
  /** Metres at evenly spaced points from start to end */
  heights: number[];
  highest: { height: number; km: number };
}

/** Coarser tiles for longer routes, so that about a dozen are enough. */
const getZoom = (km: number) =>
  km < 60 ? 11 : km < 120 ? 10 : km < 300 ? 9 : km < 1200 ? 8 : 7;

async function loadTile(path: string, signal: AbortSignal) {
  const response = await fetch(`https://tiles.mapterhorn.com/${path}.webp`, {
    signal,
  });
  if (!response.ok) throw new Error(`Elevation: ${response.status}`);
  const image = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  image.close();
  return context.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
}

/** Height of the terrain along a route; tunnels are not known. */
export async function fetchElevation(
  route: RouteResult,
  signal: AbortSignal,
): Promise<ElevationProfile> {
  const totalKm = route.distance / 1000;
  const line = createRouteLine(route.geometry, totalKm);
  const zoom = getZoom(totalKm);
  const world = 2 ** zoom;
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const [lon, lat] = pointAtKm(line, (totalKm * i) / SAMPLES).position;
    const sin = Math.sin((lat * Math.PI) / 180);
    const x = ((lon + 180) / 360) * world;
    const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world;
    return {
      tile: `${zoom}/${Math.floor(x)}/${Math.floor(y)}`,
      column: Math.floor((x % 1) * TILE_SIZE),
      row: Math.floor((y % 1) * TILE_SIZE),
    };
  });
  const tiles = new Map(
    await Promise.all(
      [...new Set(samples.map((s) => s.tile))].map(
        async (path) => [path, await loadTile(path, signal)] as const,
      ),
    ),
  );
  const raw = samples.map(({ tile, column, row }) => {
    const data = tiles.get(tile)!;
    const i = (row * TILE_SIZE + column) * 4;
    return data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
  });
  // The route does not hit the valley floor exactly: smooth single spikes.
  const heights = raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - 1), i + 2).sort((a, b) => a - b);
    return near[Math.floor((near.length - 1) / 2)];
  });
  const height = Math.max(...heights);
  return {
    heights,
    highest: { height, km: (heights.indexOf(height) / SAMPLES) * totalKm },
  };
}
