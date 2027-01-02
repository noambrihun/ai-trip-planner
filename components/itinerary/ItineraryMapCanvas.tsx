"use client";

import { useEffect, useRef } from "react";
import { loadGoogleMaps } from "@/lib/google-maps/maps-js-loader";
import { ensureSingleMap } from "@/lib/itinerary/map-day-cache";
import { mapZoomForMarkerCount, type MapPlaceMarker } from "@/lib/itinerary/map-places";

type MapCanvasProps = {
  apiKey: string;
  mapId: string;
  markers: MapPlaceMarker[];
  selectedVisit: number | null;
  onSelect: (visitNumber: number) => void;
  onError: () => void;
};

export function ItineraryMapCanvas({
  apiKey,
  mapId,
  markers,
  selectedVisit,
  onSelect,
  onError,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const infoRef = useRef<google.maps.InfoWindow | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function setup() {
      if (!containerRef.current || markers.length === 0) {
        return;
      }
      await loadGoogleMaps(apiKey);
      if (cancelled || !containerRef.current) {
        return;
      }
      if (typeof google.maps.importLibrary !== "function") {
        throw new Error("maps-import-library-missing");
      }

      const [mapsLibrary, markerLibrary, coreLibrary] = await Promise.all([
        google.maps.importLibrary("maps") as Promise<{
          Map: typeof google.maps.Map;
          InfoWindow: typeof google.maps.InfoWindow;
        }>,
        google.maps.importLibrary("marker") as Promise<{
          AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
        }>,
        google.maps.importLibrary("core") as Promise<{
          LatLngBounds: typeof google.maps.LatLngBounds;
        }>,
      ]);

      const firstMarker = markers[0]!;
      mapRef.current = ensureSingleMap(mapRef.current, () => {
        return new mapsLibrary.Map(containerRef.current as HTMLDivElement, {
          mapId,
          center: { lat: firstMarker.latitude, lng: firstMarker.longitude },
          zoom: mapZoomForMarkerCount(markers.length) ?? 12,
          disableDefaultUI: false,
          gestureHandling: "greedy",
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
      });
      infoRef.current = ensureSingleMap(infoRef.current, () => new mapsLibrary.InfoWindow());

      await renderMarkers(markerLibrary.AdvancedMarkerElement, coreLibrary.LatLngBounds);
    }

    async function renderMarkers(
      AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement,
      LatLngBounds: typeof google.maps.LatLngBounds,
    ) {
      const map = mapRef.current;
      if (!map) {
        return;
      }

      for (const marker of markersRef.current) {
        marker.map = null;
      }
      markersRef.current = [];
      infoRef.current?.close();

      const bounds = new LatLngBounds();
      let selectedMarker: google.maps.marker.AdvancedMarkerElement | null = null;
      let selectedPlace: MapPlaceMarker | null = null;

      for (const item of markers) {
        const selected = item.visitNumber === selectedVisit;
        const marker = new AdvancedMarkerElement({
          map,
          position: { lat: item.latitude, lng: item.longitude },
          content: createMarkerContent(item.visitNumber, selected),
          title: item.title,
          gmpClickable: true,
        });
        marker.addEventListener("gmp-click", () => onSelect(item.visitNumber));
        markersRef.current.push(marker);
        bounds.extend({ lat: item.latitude, lng: item.longitude });
        if (selected) {
          selectedMarker = marker;
          selectedPlace = item;
        }
      }

      if (markers.length === 1) {
        map.setCenter({ lat: markers[0]!.latitude, lng: markers[0]!.longitude });
        map.setZoom(mapZoomForMarkerCount(1) ?? 15);
      } else if (markers.length > 1) {
        map.fitBounds(bounds, 56);
      }

      if (selectedMarker && selectedPlace && infoRef.current) {
        infoRef.current.setContent(createInfoContent(selectedPlace));
        infoRef.current.open({ map, anchor: selectedMarker });
      }
    }

    void setup().catch((error: unknown) => {
      console.error("[itinerary-map]", error);
      if (!cancelled) {
        onError();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [apiKey, mapId, markers, onError, onSelect, selectedVisit]);

  useEffect(() => {
    return () => {
      for (const marker of markersRef.current) {
        marker.map = null;
      }
      markersRef.current = [];
      infoRef.current?.close();
      infoRef.current = null;
      mapRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="h-full min-h-72 w-full touch-manipulation" dir="ltr" />;
}

function createMarkerContent(visitNumber: number, selected: boolean) {
  const marker = document.createElement("div");
  marker.textContent = String(visitNumber);
  marker.setAttribute("aria-hidden", "true");
  marker.style.width = "2rem";
  marker.style.height = "2rem";
  marker.style.borderRadius = "9999px";
  marker.style.display = "flex";
  marker.style.alignItems = "center";
  marker.style.justifyContent = "center";
  marker.style.color = "#ffffff";
  marker.style.fontWeight = "700";
  marker.style.fontSize = "0.875rem";
  marker.style.boxShadow = "0 1px 4px rgba(11, 31, 58, 0.28)";
  marker.style.background = selected ? "#2dd4bf" : "#0b1f3a";
  marker.style.border = selected ? "2px solid #0f766e" : "2px solid #0b1f3a";
  return marker;
}

function createInfoContent(place: MapPlaceMarker) {
  const content = document.createElement("div");
  content.dir = "rtl";
  content.style.minWidth = "8rem";
  const title = document.createElement("p");
  title.textContent = place.title;
  title.style.margin = "0";
  title.style.fontWeight = "600";
  title.style.color = "#0b1f3a";
  const time = document.createElement("p");
  time.textContent = place.timeLabel;
  time.dir = "ltr";
  time.style.margin = "0.25rem 0 0";
  time.style.color = "#4a6078";
  content.append(title, time);
  return content;
}
