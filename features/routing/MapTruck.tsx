import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Truck } from "lucide-react";
import { type Map as MapLibreMap, Marker } from "maplibre-gl";
import { pointAtKm } from "@/lib/routing/geo";
import { kmAtMinute } from "@/lib/routing/timeline";
import type { Trip } from "./MapArea";
import type { TripClock } from "./tripClock";

/** The truck of the played tour, moved without rendering anything. */
export function MapTruck({
  map,
  trip,
  clock,
  isFollowing,
}: {
  map: MapLibreMap;
  trip: Trip;
  clock: TripClock;
  isFollowing: boolean;
}) {
  const [element] = useState(() => document.createElement("div"));

  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([0, 0]).addTo(map);
    marker.getElement().style.zIndex = "6";
    let last = 0;
    const move = () => {
      const minute = clock.get();
      if (minute === null) return;
      const { position, bearing } = pointAtKm(
        trip.line,
        kmAtMinute(trip.parts, minute),
      );
      marker.setLngLat(position);
      if (!isFollowing) return;
      // Smooth at any frame rate: bends must not shake the camera.
      const now = performance.now();
      const seconds = last === 0 ? 0.016 : Math.min(0.1, (now - last) / 1000);
      last = now;
      const turnShare = 1 - Math.exp(-seconds * 1.6);
      const tiltShare = 1 - Math.exp(-seconds * 3);
      const current = map.getBearing();
      const turn = ((bearing - current + 540) % 360) - 180;
      map.jumpTo({
        center: position,
        bearing: current + turn * turnShare,
        zoom: map.getZoom() + (FOLLOW.zoom - map.getZoom()) * tiltShare,
        pitch: map.getPitch() + (FOLLOW.pitch - map.getPitch()) * tiltShare,
      });
    };
    move();
    const stop = clock.onFrame(move);
    return () => {
      stop();
      marker.remove();
    };
  }, [map, trip, clock, isFollowing, element]);

  return createPortal(
    <span className="pointer-events-none flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-white bg-blue-600 text-white shadow-lg">
      <Truck className="h-5 w-5" />
    </span>,
    element,
  );
}

const FOLLOW = { zoom: 9.8, pitch: 55 };
