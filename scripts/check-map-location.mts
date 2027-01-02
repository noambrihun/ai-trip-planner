import { fetchMapPlaceLocation } from "../lib/google-maps/fetch-map-place-location.ts";
import { readMapsJsSettings } from "../lib/google-maps/maps-js-settings.ts";

process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";
process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = "browser-key-not-real-0001";
process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID = "map-id-not-real-0001";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const calls: Array<{ url: string; fieldMask: string | null; key: string | null }> = [];
const located = await fetchMapPlaceLocation("ChIJMorning01", {
  fetch: async (url, init) => {
    const headers = new Headers(init?.headers);
    calls.push({
      url: String(url),
      fieldMask: headers.get("X-Goog-FieldMask"),
      key: headers.get("X-Goog-Api-Key"),
    });
    return jsonResponse({
      id: "ChIJMorning01",
      location: { latitude: 38.71, longitude: -9.14 },
    });
  },
});

const failed = await fetchMapPlaceLocation("ChIJMorning01", {
  fetch: async () => jsonResponse({ error: "nope" }, 403),
});

const settings = readMapsJsSettings();
const report = {
  essentialsMask: calls[0]?.fieldMask === "id,location",
  serverKeyUsed: calls[0]?.key === "test-server-key-not-real-0001",
  browserKeyNotUsed: calls[0]?.key !== "browser-key-not-real-0001",
  locationParsed: located.ok && located.latitude === 38.71 && located.longitude === -9.14,
  failedClosed: failed.ok === false,
  publicSettings:
    settings?.apiKey === "browser-key-not-real-0001" && settings.mapId === "map-id-not-real-0001",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
