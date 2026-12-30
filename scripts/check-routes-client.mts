import { computeRoute, parseDurationSeconds } from "../lib/google-maps/routes.ts";
import { fetchPlaceLocation } from "../lib/google-maps/place-location.ts";
import { fetchTimeZoneId } from "../lib/google-maps/timezone.ts";

process.env.GOOGLE_ROUTES_ENABLED = "true";
process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const calls: Array<{ url: string; fieldMask: string | null; body: string | null }> = [];

const walk = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "WALK",
  },
  {
    fetch: async (url, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(url),
        fieldMask: headers.get("X-Goog-FieldMask"),
        body: typeof init?.body === "string" ? init.body : null,
      });
      return jsonResponse({ routes: [{ distanceMeters: 772, duration: "165s" }] });
    },
  },
);

const drive = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "DRIVE",
  },
  {
    fetch: async (_url, init) => {
      calls.push({
        url: "drive",
        fieldMask: null,
        body: typeof init?.body === "string" ? init.body : null,
      });
      return jsonResponse({ routes: [{ distanceMeters: 1200, duration: "180.4s" }] });
    },
  },
);

const transitMissingTime = await computeRoute({
  originPlaceId: "ChIJOrigin001",
  destinationPlaceId: "ChIJDest0002",
  travelMode: "TRANSIT",
});

const transit = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "TRANSIT",
    departureTime: "2027-06-01T09:00:00Z",
  },
  {
    fetch: async (_url, init) => {
      calls.push({
        url: "transit",
        fieldMask: null,
        body: typeof init?.body === "string" ? init.body : null,
      });
      return jsonResponse({ routes: [{ distanceMeters: 2400, duration: "900s" }] });
    },
  },
);

const noRoute = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "WALK",
  },
  { fetch: async () => jsonResponse({ routes: [] }) },
);

const forbidden = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "WALK",
  },
  { fetch: async () => jsonResponse({ error: "nope" }, 403) },
);

const timeout = await computeRoute(
  {
    originPlaceId: "ChIJOrigin001",
    destinationPlaceId: "ChIJDest0002",
    travelMode: "WALK",
  },
  {
    timeoutMs: 20,
    fetch: async (_url, init) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (init?.signal?.aborted) {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }
      return jsonResponse({ routes: [{ distanceMeters: 1, duration: "1s" }] });
    },
  },
);

const location = await fetchPlaceLocation("ChIJOrigin001", {
  fetch: async (_url, init) => {
    const headers = new Headers(init?.headers);
    calls.push({
      url: "location",
      fieldMask: headers.get("X-Goog-FieldMask"),
      body: null,
    });
    return jsonResponse({
      id: "ChIJOrigin001",
      location: { latitude: 50.08, longitude: 14.43 },
    });
  },
});

const zone = await fetchTimeZoneId(
  { latitude: 50.08, longitude: 14.43, timestampSeconds: 1_812_000_000 },
  {
    fetch: async (url) => {
      calls.push({ url: String(url), fieldMask: null, body: null });
      return jsonResponse({ status: "OK", timeZoneId: "Europe/Prague" });
    },
  },
);

const walkBody = calls[0]?.body ? JSON.parse(calls[0].body) : {};
const driveBody = calls.find((call) => call.url === "drive")?.body;
const transitBody = calls.find((call) => call.url === "transit")?.body;
const parsedDrive = driveBody ? JSON.parse(driveBody) : {};
const parsedTransit = transitBody ? JSON.parse(transitBody) : {};
const publicText = JSON.stringify({ walk, drive, transit, location, zone });

const report = {
  walkOk: walk.ok && walk.distanceMeters === 772 && walk.durationSeconds === 165,
  fieldMaskLimited: calls[0]?.fieldMask === "routes.distanceMeters,routes.duration",
  walkNoTraffic: walkBody.travelMode === "WALK" && walkBody.routingPreference === undefined,
  driveEssentials: parsedDrive.routingPreference === "TRAFFIC_UNAWARE",
  transitNeedsTime: !transitMissingTime.ok,
  transitHasDeparture: parsedTransit.departureTime === "2027-06-01T09:00:00Z",
  durationParsed: parseDurationSeconds("180.4s") === 180,
  noRoute: !noRoute.ok && noRoute.code === "no_route",
  forbidden: !forbidden.ok && forbidden.retryable === false,
  timeout: !timeout.ok && timeout.code === "timeout",
  locationMask: calls.find((call) => call.url === "location")?.fieldMask === "id,location",
  locationOk: location.ok && location.latitude === 50.08,
  zoneOk: zone.ok && zone.timeZoneId === "Europe/Prague",
  keyHidden: !publicText.includes("test-server-key-not-real-0001"),
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
