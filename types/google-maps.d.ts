export {};

declare global {
  namespace google.maps {
    class Map {
      constructor(element: HTMLElement, options: Record<string, unknown>);
      fitBounds(bounds: LatLngBounds, padding?: number): void;
      setCenter(latLng: { lat: number; lng: number }): void;
      setZoom(zoom: number): void;
    }

    class LatLngBounds {
      constructor();
      extend(latLng: { lat: number; lng: number }): void;
    }

    class InfoWindow {
      constructor(options?: Record<string, unknown>);
      close(): void;
      open(options: { map: Map; anchor?: marker.AdvancedMarkerElement }): void;
      setContent(content: Node | string): void;
    }

    namespace marker {
      class AdvancedMarkerElement {
        constructor(options: Record<string, unknown>);
        map: Map | null;
        addEventListener(type: string, listener: () => void): void;
      }
    }

    function importLibrary(name: string): Promise<Record<string, unknown>>;
  }

  interface Window {
    google?: {
      maps: typeof google.maps;
    };
  }
}
