import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type Map as MapLibreMap,
  Marker,
  Popup,
} from "maplibre-gl";
import type { Coord } from "@/lib/routing/types";

/** React content at a place of the map. */
export function MapMarker({
  map,
  coord,
  offset = NO_OFFSET,
  zIndex,
  onDragEnd,
  onDragStart,
  children,
}: {
  map: MapLibreMap;
  coord: Coord;
  offset?: [number, number];
  zIndex?: number;
  /** Makes the marker draggable. */
  onDragEnd?: (coord: Coord) => void;
  onDragStart?: () => void;
  children: React.ReactNode;
}) {
  const [element] = useState(() => document.createElement("div"));
  const markerRef = useRef<Marker | null>(null);
  const handlers = useRef({ onDragEnd, onDragStart });
  useEffect(() => {
    handlers.current = { onDragEnd, onDragStart };
  });
  const isDraggable = onDragEnd !== undefined;
  const { lon, lat } = coord;
  const [x, y] = offset;

  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([0, 0]).addTo(map);
    marker.on("dragstart", () => handlers.current.onDragStart?.());
    marker.on("dragend", () => {
      const position = marker.getLngLat();
      handlers.current.onDragEnd?.({ lon: position.lng, lat: position.lat });
    });
    markerRef.current = marker;
    return () => {
      marker.remove();
    };
  }, [map, element]);
  useEffect(() => {
    markerRef.current?.setOffset([x, y]).setLngLat([lon, lat]);
  }, [map, lon, lat, x, y]);
  useEffect(() => {
    markerRef.current?.setDraggable(isDraggable);
  }, [map, isDraggable]);
  useEffect(() => {
    markerRef.current!.getElement().style.zIndex = String(zIndex ?? 0);
  }, [map, zIndex]);

  return createPortal(children, element);
}
const NO_OFFSET: [number, number] = [0, 0];

/** React content in a bubble that finds its own side of the place. */
export function MapPopup({
  map,
  coord,
  shift = 0,
  gap = 18,
  isInteractive = false,
  onClose,
  children,
}: {
  map: MapLibreMap;
  coord: Coord;
  /** Pixels beside and around the place that stay free. */
  shift?: number;
  gap?: number;
  isInteractive?: boolean;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const [element] = useState(() => document.createElement("div"));
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const { lon, lat } = coord;

  useEffect(() => {
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      focusAfterOpen: false,
      maxWidth: "300px",
      offset: {
        center: [shift, 0],
        top: [shift, gap],
        "top-left": [shift, gap],
        "top-right": [shift, gap],
        bottom: [shift, -gap],
        "bottom-left": [shift, -gap],
        "bottom-right": [shift, -gap],
        left: [shift + gap, 0],
        right: [shift - gap, 0],
      },
      className: isInteractive ? "tms-popup tms-popup-interactive" : "tms-popup",
    })
      .setLngLat([lon, lat])
      .setDOMContent(element)
      .addTo(map);
    const handleClose = () => close.current?.();
    map.on("click", handleClose);
    map.on("dragstart", handleClose);
    return () => {
      map.off("click", handleClose);
      map.off("dragstart", handleClose);
      popup.remove();
    };
  }, [map, element, lon, lat, shift, gap, isInteractive]);

  return createPortal(children, element);
}
