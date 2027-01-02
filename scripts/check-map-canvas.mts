import { readFileSync } from "node:fs";

const canvas = readFileSync(new URL("../components/itinerary/ItineraryMapCanvas.tsx", import.meta.url), "utf8");
const modal = readFileSync(new URL("../components/itinerary/ItineraryMapModal.tsx", import.meta.url), "utf8");
const loader = readFileSync(new URL("../lib/google-maps/maps-js-loader.ts", import.meta.url), "utf8");

const report = {
  loadsCoreLibrary: canvas.includes('importLibrary("core")'),
  latLngBoundsFromCore: canvas.includes("coreLibrary.LatLngBounds"),
  noJerusalemDefault: !canvas.includes("31.78") && !canvas.includes("35.22"),
  usesSharedLoader: canvas.includes("loadGoogleMaps(apiKey)"),
  officialCallback: loader.includes("callback") && loader.includes("google.maps.__ib__"),
  noScriptOnloadReady: !loader.includes("onload") && !canvas.includes("script.onload"),
  noArtificialTimeout: !loader.includes("setTimeout") && !canvas.includes("setTimeout"),
  logsOriginalError: canvas.includes('console.error("[itinerary-map]"'),
  hidesMapWithoutMarkers: modal.includes("settings && day && hasMarkers"),
  emptyMapCard: modal.includes("EmptyMapDay") && modal.includes("אין מיקומים מאומתים להצגה במפה"),
  emptyMapSearchLinks: modal.includes("googleMapsSearchUrl") && modal.includes("חיפוש ב־Google Maps"),
  hidesMapErrorWithoutMarkers: modal.includes("message ?? (hasMarkers ? mapError : null)"),
  sessionRetainRelease: modal.includes("retainMapDaySession") && modal.includes("releaseMapDaySession"),
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
