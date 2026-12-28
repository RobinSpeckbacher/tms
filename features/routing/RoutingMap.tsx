"use client";

import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  type MapLayerMouseEvent,
  type MapMouseEvent,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  Coffee,
  Construction,
  OctagonX,
  TrainFront,
  TriangleAlert,
} from "lucide-react";
import { createRouteLine, projectToLine } from "@/lib/routing/geo";
import type { Coord, RouteResult } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { MapMarker, MapPopup } from "./mapParts";
import type { Trip } from "./MapArea";
import { MapTruck } from "./MapTruck";
import { type MapStop, StopCard, StopPin } from "./StopPin";
import { StatusMessage } from "./StatusMessage";
import type { TripClock } from "./tripClock";

setWorkerUrl("/maplibre-gl-worker.mjs");

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
  "https://tiles.openfreemap.org/styles/liberty";
const FONT = ["Noto Sans Regular"];
const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};
const SOURCES = ["alternatives", "route", "toll", "toll-points"] as const;
type SourceId = (typeof SOURCES)[number];

const TERRAIN = "terrain";
const HILLSHADE = "hillshade";

export interface MapFocus {
  coord: Coord;
  zoom?: number;
}

export interface MapPoint {
  id: string;
  kind:
    | "jam"
    | "warning"
    | "closure"
    | "roadworks"
    | "parking"
    | "break"
    | "rail";
  /** Text beside the symbol, like the time of a break */
  label?: string;
  coord: Coord;
  title: string;
  detail: string;
}

export interface MapMenuItem {
  label: string;
  onSelect: (coord: Coord) => void;
}

interface RoutingMapProps {
  stops: MapStop[];
  /** All routes, the ones not chosen are drawn grey. */
  routes: RouteResult[];
  route: RouteResult | null;
  tollLines: [number, number][][];
  tollPoints: { position: [number, number]; label: string }[];
  /** The map shows everything again when this changes. */
  fitKey: string;
  /** Next click on the map sets a stop. */
  isPicking?: boolean;
  onPick?: (coord: Coord) => void;
  onMoveStop?: (id: string, coord: Coord) => void;
  /** Traffic, parking and rail stations */
  points?: MapPoint[];
  onSelectRoute?: (index: number) => void;
  /** The route line was pulled to a place, away from this kilometre. */
  onPullRoute?: (coord: Coord, km: number) => void;
  /** Opens on a right click, or on every click with `isMenuOnClick`. */
  menu?: MapMenuItem[];
  isMenuOnClick?: boolean;
  /** The tour that is played, null if none is. */
  trip?: Trip | null;
  clock?: TripClock;
  isFollowing?: boolean;
  /** Dragging the map ends the ride along. */
  onStopFollowing?: () => void;
  is3D?: boolean;
  /** Moves the map there when the object changes. */
  focus?: MapFocus | null;
  onSelectPoint?: (id: string) => void;
}

const lines = (paths: [number, number][][]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: paths.map((coordinates, index) => ({
    type: "Feature",
    properties: { index },
    geometry: { type: "LineString", coordinates },
  })),
});

/** German place names where the map data has them. */
function showGermanNames(map: MapLibreMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== "symbol") continue;
    const field = JSON.stringify(layer.layout?.["text-field"] ?? "");
    if (!field.includes("name") || field.includes('"ref"')) continue;
    map.setLayoutProperty(layer.id, "text-field", [
      "coalesce",
      ["get", "name:de"],
      ["get", "name"],
    ]);
  }
}

function addLayers(map: MapLibreMap) {
  for (const id of SOURCES) map.addSource(id, { type: "geojson", data: EMPTY });
  const line = (id: SourceId, color: string, width: number, dash?: number[]) =>
    map.addLayer({
      id,
      type: "line",
      source: id,
      layout: { "line-cap": dash ? "butt" : "round", "line-join": "round" },
      paint: {
        "line-color": color,
        "line-width": width,
        ...(dash && { "line-dasharray": dash }),
      },
    });
  line("alternatives", "#94a3b8", 6);
  map.addLayer({
    id: "route-casing",
    type: "line",
    source: "route",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": 10 },
  });
  line("route", "#155dfc", 6);
  // Wide and invisible, so that the thin line is easy to grab.
  map.addLayer({
    id: "route-grip",
    type: "line",
    source: "route",
    paint: { "line-color": "#000000", "line-opacity": 0, "line-width": 18 },
  });
  line("toll", "#fbbf24", 2.5, [2, 2]);
  map.addLayer({
    id: "toll-points",
    type: "circle",
    source: "toll-points",
    paint: {
      "circle-radius": 6,
      "circle-color": "#f59e0b",
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "toll-labels",
    type: "symbol",
    source: "toll-points",
    layout: {
      "text-field": ["get", "label"],
      "text-font": FONT,
      "text-size": 12,
      "text-anchor": "left",
      "text-offset": [0.9, 0],
    },
    paint: {
      "text-color": "#92400e",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2,
    },
  });
}

/** The elevation profile lies over the bottom of the map. */
const NO_POINTS: MapPoint[] = [];
const PADDING = { top: 110, left: 80, right: 90, bottom: 240 };

/** The map stays where it was when the user switches between tours. */
let lastView = { center: [13.3, 47.7] as [number, number], zoom: 6 };

export default function RoutingMap(props: RoutingMapProps) {
  const { stops, routes, route, tollLines, tollPoints, fitKey } = props;
  const { points = [], trip = null, menu = [] } = props;
  const isPicking = props.isPicking === true;
  const isFollowing = props.isFollowing === true;
  const is3D = props.is3D === true;
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [menuCoord, setMenuCoord] = useState<Coord | null>(null);
  /** Point of the route under the mouse, can be pulled to a new place. */
  const [handle, setHandle] = useState<Coord | null>(null);
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null);
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);

  // The map's listeners are registered once and read the latest props here.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    let instance: MapLibreMap;
    try {
      instance = new MapLibreMap({
        container: containerRef.current!,
        style: STYLE_URL,
        ...lastView,
        attributionControl: false,
        // Sharper than this costs a lot of time and is hardly visible.
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        fadeDuration: 150,
        refreshExpiredTiles: false,
      });
    } catch (error) {
      console.error("Map could not be created:", error);
      // Reported from a callback, as the state belongs to this failed start.
      const timer = setTimeout(() => setHasFailed(true));
      return () => clearTimeout(timer);
    }
    let isLoaded = false;
    // The bottom right corner belongs to the assistant button.
    instance.addControl(
      new AttributionControl({
        compact: false,
        customAttribution: STYLE_URL.includes("openfreemap")
          ? undefined
          : "© OpenStreetMap",
      }),
      "bottom-left",
    );
    instance.addControl(new NavigationControl({ visualizePitch: true }), "top-right");

    instance.on("load", () => {
      isLoaded = true;
      showGermanNames(instance);
      addLayers(instance);
      setMap(instance);
    });
    instance.on("error", (event) => {
      console.error("Map error:", event.error);
      // Single missing tiles are no reason to hide the map.
      if (!isLoaded) setHasFailed(true);
    });
    instance.on("moveend", () => {
      const { lng, lat } = instance.getCenter();
      lastView = { center: [lng, lat], zoom: instance.getZoom() };
    });
    const toCoord = ({ lngLat }: MapMouseEvent): Coord => ({
      lon: lngLat.lng,
      lat: lngLat.lat,
    });
    instance.on("click", (event) => {
      const { isPicking: picks, onPick, isMenuOnClick, onSelectRoute } = latest.current;
      if (picks === true) {
        onPick?.(toCoord(event));
        return;
      }
      const [alternative] = instance.queryRenderedFeatures(event.point, {
        layers: ["alternatives"],
      });
      if (alternative !== undefined) {
        const { routes: all, route: chosen } = latest.current;
        const others = all.flatMap((r, i) => (r === chosen ? [] : [i]));
        onSelectRoute?.(others[alternative.properties.index as number]);
        return;
      }
      if (isMenuOnClick === true) setMenuCoord(toCoord(event));
    });
    instance.on("contextmenu", (event) => {
      if ((latest.current.menu ?? []).length > 0) setMenuCoord(toCoord(event));
    });
    instance.on("dragstart", () => {
      latest.current.onStopFollowing?.();
    });

    const startPull = (event: MapLayerMouseEvent) => {
      const { isPicking: picks, onPullRoute, route: current } = latest.current;
      if (picks === true || onPullRoute === undefined || current === null) return;
      if (event.originalEvent.button !== 0) return;
      event.preventDefault();
      const origin = event.point;
      const from = projectToLine(
        createRouteLine(current.geometry, current.distance / 1000),
        toCoord(event),
      );
      let target: Coord | null = null;
      const onMove = (e: MapMouseEvent) => {
        if (target === null && e.point.dist(origin) < 6) return;
        target = toCoord(e);
        setHandle(target);
      };
      instance.on("mousemove", onMove);
      instance.once("mouseup", () => {
        instance.off("mousemove", onMove);
        setHandle(null);
        if (target !== null) onPullRoute(target, from.km);
      });
    };
    instance.on("mousedown", "route-grip", startPull);
    instance.on("mousemove", "route-grip", (event) => {
      const { isPicking: picks, onPullRoute, trip: isPlaying } = latest.current;
      if (picks === true || onPullRoute === undefined || isPlaying) return;
      if (event.originalEvent.buttons === 0) setHandle(toCoord(event));
      instance.getCanvas().style.cursor = "grab";
    });
    instance.on("mouseleave", "route-grip", (event) => {
      if (event.originalEvent.buttons === 0) setHandle(null);
      instance.getCanvas().style.cursor =
        latest.current.isPicking === true ? "crosshair" : "";
    });

    return () => {
      setMap(null);
      instance.remove();
    };
  }, [attempt]);

  useEffect(() => {
    if (map === null) return;
    const set = (id: SourceId, data: GeoJSON.FeatureCollection) => {
      void map.getSource<GeoJSONSource>(id)?.setData(data);
    };
    set(
      "alternatives",
      lines(routes.filter((r) => r !== route).map((r) => r.geometry)),
    );
    set("route", lines(route === null ? [] : [route.geometry]));
    set("toll", lines(tollLines));
    set("toll-points", {
      type: "FeatureCollection",
      features: tollPoints.map(({ position, label }) => ({
        type: "Feature",
        properties: { label },
        geometry: { type: "Point", coordinates: position },
      })),
    });
  }, [map, route, routes, tollLines, tollPoints]);

  useEffect(() => {
    if (map !== null) map.getCanvas().style.cursor = isPicking ? "crosshair" : "";
  }, [map, isPicking]);

  useEffect(() => {
    if (map === null) return;
    const { stops: current, routes: all } = latest.current;
    const points =
      current.length > 0
        ? current.map(({ coord }): [number, number] => [coord.lon, coord.lat])
        : all.flatMap((r) => r.geometry);
    if (points.length === 0) return;
    const bounds = new LngLatBounds();
    for (const point of points) bounds.extend(point);
    map.fitBounds(bounds, { padding: PADDING, maxZoom: 13, duration: 600 });
  }, [map, fitKey]);

  useEffect(() => {
    if (map === null) return;
    // Terrain and shadows need a source each, or both get blurry.
    for (const id of [TERRAIN, HILLSHADE])
      if (is3D && map.getSource(id) === undefined)
        map.addSource(id, {
          type: "raster-dem",
          tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"],
          encoding: "terrarium",
          tileSize: 512,
          maxzoom: 11,
          attribution:
            '<a href="https://mapterhorn.com/attribution" target="_blank">© Mapterhorn</a>',
        });
    map.setTerrain(is3D ? { source: TERRAIN, exaggeration: 1.8 } : null);
    // Shadows make the mountains visible from far away too.
    if (is3D && map.getLayer(HILLSHADE) === undefined)
      map.addLayer(
        {
          id: HILLSHADE,
          type: "hillshade",
          source: HILLSHADE,
          paint: {
            "hillshade-exaggeration": 0.35,
            "hillshade-shadow-color": "#475569",
          },
        },
        "alternatives",
      );
    if (map.getLayer(HILLSHADE) !== undefined)
      map.setLayoutProperty(HILLSHADE, "visibility", is3D ? "visible" : "none");
    map.easeTo({ pitch: is3D ? 60 : 0, ...(!is3D && { bearing: 0 }), duration: 800 });
  }, [map, is3D]);

  const focus = props.focus ?? null;
  useEffect(() => {
    if (map === null || focus === null) return;
    map.flyTo({
      center: [focus.coord.lon, focus.coord.lat],
      zoom: focus.zoom ?? Math.max(map.getZoom(), 11),
      duration: 900,
    });
  }, [map, focus]);

  const wasFollowing = useRef(false);
  useEffect(() => {
    if (map !== null && wasFollowing.current && !isFollowing && trip === null) {
      const bounds = new LngLatBounds();
      for (const { coord } of latest.current.stops)
        bounds.extend([coord.lon, coord.lat]);
      if (!bounds.isEmpty())
        map.fitBounds(bounds, {
          padding: PADDING,
          bearing: 0,
          pitch: latest.current.is3D === true ? 60 : 0,
          duration: 1000,
        });
    }
    if (isFollowing) wasFollowing.current = true;
    else if (trip === null) wasFollowing.current = false;
  }, [map, isFollowing, trip]);

  const hoveredStop = stops.find((stop) => stop.id === hoveredStopId);
  const hoveredPoint = points.find((point) => point.id === hoveredPointId);
  const offsets = spreadStops(stops);

  return (
    <div className="relative h-full min-h-[420px] w-full bg-slate-100">
      <div
        ref={containerRef}
        className={cn("absolute! inset-0", hasFailed && "invisible")}
      />
      {map !== null && (
        <>
          {/* Every marker costs time per frame, so the ride goes without them. */}
          {(isFollowing ? NO_POINTS : points).map((point) => (
            <MapMarker key={point.id} map={map} coord={point.coord} zIndex={1}>
              <PointPin
                point={point}
                onSelect={
                  props.onSelectPoint === undefined ||
                  (point.kind !== "parking" && point.kind !== "break")
                    ? undefined
                    : () => props.onSelectPoint?.(point.id)
                }
                onHover={(isHovered) =>
                  setHoveredPointId(isHovered ? point.id : null)
                }
              />
            </MapMarker>
          ))}
          {stops.map((stop, i) => (
            <MapMarker
              key={stop.id}
              map={map}
              coord={stop.coord}
              offset={offsets[i]}
              zIndex={stop.id === hoveredStopId ? 5 : stop.role === null ? 2 : 3}
              onDragStart={() => setHoveredStopId(null)}
              onDragEnd={
                props.onMoveStop === undefined
                  ? undefined
                  : (coord) => props.onMoveStop?.(stop.id, coord)
              }
            >
              <StopPin
                stop={stop}
                isHovered={stop.id === hoveredStopId}
                onHover={(isHovered) => setHoveredStopId(isHovered ? stop.id : null)}
              />
            </MapMarker>
          ))}
          {hoveredStop !== undefined && trip === null && (
            <MapPopup
              map={map}
              coord={hoveredStop.coord}
              shift={offsets[stops.indexOf(hoveredStop)][0]}
              gap={hoveredStop.role === null ? 22 : 46}
            >
              <StopCard stop={hoveredStop} />
            </MapPopup>
          )}
          {hoveredPoint !== undefined && (
            <MapPopup map={map} coord={hoveredPoint.coord}>
              <div className="max-w-[260px] px-3 py-2.5 text-xs text-slate-600">
                <p className="text-sm font-semibold text-slate-900">
                  {hoveredPoint.title}
                </p>
                <p className="mt-0.5">{hoveredPoint.detail}</p>
              </div>
            </MapPopup>
          )}
          {handle !== null && hoveredStop === undefined && hoveredPoint === undefined && (
            <MapMarker map={map} coord={handle} zIndex={1}>
              <span className="pointer-events-none relative block h-4 w-4 rounded-full border-[3px] border-blue-600 bg-white shadow-md">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[11px] text-white">
                  Ziehen für Zwischenziel
                </span>
              </span>
            </MapMarker>
          )}
          {trip !== null && props.clock !== undefined && (
            <MapTruck
              map={map}
              trip={trip}
              clock={props.clock}
              isFollowing={isFollowing}
            />
          )}
          {menuCoord !== null && menu.length > 0 && (
            <MapPopup
              map={map}
              coord={menuCoord}
              gap={6}
              isInteractive
              onClose={() => setMenuCoord(null)}
            >
              <ul className="min-w-44 py-1 text-sm text-slate-800">
                {menu.map(({ label, onSelect }) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuCoord(null);
                        onSelect(menuCoord);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-blue-50 focus-visible:bg-blue-50 focus-visible:outline-none"
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </MapPopup>
          )}
        </>
      )}
      {map === null && !hasFailed && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
          Karte wird geladen…
        </p>
      )}
      {hasFailed && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <StatusMessage
            tone="error"
            title="Karte nicht erreichbar"
            action={{
              label: "Erneut laden",
              onClick: () => {
                setHasFailed(false);
                setAttempt((n) => n + 1);
              },
            }}
          >
            Du kannst links trotzdem weiterplanen. Prüfe die
            Internetverbindung und lade die Karte erneut.
          </StatusMessage>
        </div>
      )}
      {isPicking && (
        <p className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white">
          Klicke auf die Karte, um den Stopp zu setzen
        </p>
      )}
    </div>
  );
}

const POINT_STYLE = {
  jam: { Icon: TriangleAlert, className: "bg-red-600" },
  closure: { Icon: OctagonX, className: "bg-red-600" },
  warning: { Icon: TriangleAlert, className: "bg-amber-600" },
  roadworks: { Icon: Construction, className: "bg-amber-600" },
  parking: { Icon: null, className: "bg-sky-700" },
  break: { Icon: Coffee, className: "bg-amber-600" },
  rail: { Icon: TrainFront, className: "bg-violet-700" },
};

function PointPin({
  point,
  onSelect,
  onHover,
}: {
  point: MapPoint;
  onSelect?: () => void;
  onHover: (isHovered: boolean) => void;
}) {
  const { Icon, className } = POINT_STYLE[point.kind];
  return (
    <button
      type="button"
      aria-label={`${point.title}, ${point.detail}`}
      onClick={(event) => {
        // The map would open its menu.
        event.stopPropagation();
        onSelect?.();
      }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className={cn(
        "flex h-6 min-w-6 items-center justify-center gap-1 rounded-md border-2 border-white px-0.5 text-white shadow transition-transform hover:scale-115",
        onSelect === undefined ? "cursor-help" : "cursor-pointer",
        className,
      )}
    >
      {Icon === null ? (
        <span className="px-0.5 text-[13px] font-bold leading-none">P</span>
      ) : (
        <Icon className="h-3.5 w-3.5" />
      )}
      {point.label !== undefined && (
        <span className="pr-1 text-[11px] font-semibold tabular-nums">
          {point.label}
        </span>
      )}
    </button>
  );
}

/** Stops at the same place side by side, so that each can be reached. */
function spreadStops(stops: MapStop[]): [number, number][] {
  const key = ({ coord }: MapStop) => `${coord.lon},${coord.lat}`;
  return stops.map((stop, i) => {
    const same = stops.flatMap((s, j) => (key(s) === key(stop) ? [j] : []));
    return [(same.indexOf(i) - (same.length - 1) / 2) * 30, 0];
  });
}
