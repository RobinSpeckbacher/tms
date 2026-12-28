"use client";

import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  type MapLayerMouseEvent,
  type MapLayerTouchEvent,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Coord, RouteResult } from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { StatusMessage } from "./StatusMessage";

setWorkerUrl("/maplibre-gl-worker.mjs");

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
  "https://tiles.openfreemap.org/styles/liberty";
const FONT = ["Noto Sans Regular"];
const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};
const SOURCES = ["alternatives", "route", "toll", "toll-points", "stops"] as const;
type SourceId = (typeof SOURCES)[number];

export interface MapStop {
  id: string;
  /** "3", or "3/4" for stops at the same place */
  label: string;
  coord: Coord;
  color: string;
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
}

const lines = (paths: [number, number][][]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: paths.map((coordinates) => ({
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates },
  })),
});

const stopPoints = (stops: MapStop[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: stops.map(({ id, label, color, coord }) => ({
    type: "Feature",
    properties: { id, color, label },
    geometry: { type: "Point", coordinates: [coord.lon, coord.lat] },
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
  line("alternatives", "#94a3b8", 5);
  line("route", "#155dfc", 6);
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
  map.addLayer({
    id: "stops",
    type: "circle",
    source: "stops",
    paint: {
      "circle-radius": 13,
      "circle-color": ["get", "color"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "stop-numbers",
    type: "symbol",
    source: "stops",
    layout: {
      "text-field": ["get", "label"],
      "text-font": FONT,
      "text-size": 13,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": "#ffffff" },
  });
}

/** The map stays where it was when the user switches between tours. */
let lastView = { center: [13.3, 47.7] as [number, number], zoom: 6 };

export default function RoutingMap(props: RoutingMapProps) {
  const { stops, routes, route, tollLines, tollPoints, fitKey } = props;
  const isPicking = props.isPicking === true;
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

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
    instance.addControl(new NavigationControl({ showCompass: false }), "top-right");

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
    instance.on("click", (event) => {
      if (latest.current.isPicking !== true) return;
      latest.current.onPick?.({ lon: event.lngLat.lng, lat: event.lngLat.lat });
    });

    const startDrag = (event: MapLayerMouseEvent | MapLayerTouchEvent) => {
      const id = event.features?.[0]?.properties.id as string | undefined;
      if (id === undefined || latest.current.isPicking === true) return;
      event.preventDefault();
      const [move, end] =
        event.type === "touchstart"
          ? (["touchmove", "touchend"] as const)
          : (["mousemove", "mouseup"] as const);
      let coord: Coord | null = null;
      const onMove = (e: { lngLat: { lng: number; lat: number } }) => {
        const target = { lon: e.lngLat.lng, lat: e.lngLat.lat };
        coord = target;
        void instance.getSource<GeoJSONSource>("stops")?.setData(
          stopPoints(
            latest.current.stops.map((stop) =>
              stop.id === id ? { ...stop, coord: target } : stop,
            ),
          ),
        );
      };
      instance.on(move, onMove);
      instance.once(end, () => {
        instance.off(move, onMove);
        if (coord !== null) latest.current.onMoveStop?.(id, coord);
      });
    };
    instance.on("mousedown", "stops", startDrag);
    instance.on("touchstart", "stops", startDrag);
    instance.on("mouseenter", "stops", () => {
      if (latest.current.isPicking !== true)
        instance.getCanvas().style.cursor = "grab";
    });
    instance.on("mouseleave", "stops", () => {
      instance.getCanvas().style.cursor = latest.current.isPicking === true
        ? "crosshair"
        : "";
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
    void map?.getSource<GeoJSONSource>("stops")?.setData(stopPoints(stops));
  }, [map, stops]);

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
    map.fitBounds(bounds, { padding: 70, maxZoom: 13, duration: 600 });
  }, [map, fitKey]);

  return (
    <div className="relative h-full min-h-[420px] w-full bg-slate-100">
      <div
        ref={containerRef}
        className={cn("absolute! inset-0", hasFailed && "invisible")}
      />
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
