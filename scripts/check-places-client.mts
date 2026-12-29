import { fetchPlaceDetails, searchPlacesText } from "../lib/google-maps/places.ts";
import { loadOwnedPlaceAddress } from "../lib/google-maps/show-place-address.ts";
import { memoryMapsUsageStore, resetMemoryMapsUsage } from "../lib/google-maps/maps-usage.ts";
import { googleMapsPlaceUrl } from "../lib/itinerary/maps-links.ts";

const previousEnabled = process.env.GOOGLE_PLACES_ENABLED;
const previousKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
process.env.GOOGLE_PLACES_ENABLED = "true";
process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const searchCalls: Array<{ url: string; fieldMask: string | null; key: string | null }> = [];
const searchOk = await searchPlacesText("Jardin des Tuileries, Paris", {
  fetch: async (url, init) => {
    const headers = new Headers(init?.headers);
    searchCalls.push({
      url: String(url),
      fieldMask: headers.get("X-Goog-FieldMask"),
      key: headers.get("X-Goog-Api-Key"),
    });
    return jsonResponse({
      places: [
        {
          id: "ChIJTuileries1",
          displayName: { text: "Jardin des Tuileries" },
          formattedAddress: "Jardin des Tuileries, 75001 Paris, France",
          addressComponents: [],
          location: { latitude: 48.86, longitude: 2.33 },
          types: ["park"],
          primaryType: "park",
          businessStatus: "OPERATIONAL",
        },
      ],
    });
  },
});

const broken = await searchPlacesText("broken", {
  fetch: async () => new Response("not-json", { status: 200 }),
});
const unauthorizedHttp = await searchPlacesText("denied", {
  fetch: async () => jsonResponse({ error: "nope" }, 403),
});
const details = await fetchPlaceDetails("ChIJTuileries1", {
  fetch: async (_url, init) => {
    const headers = new Headers(init?.headers);
    searchCalls.push({
      url: "details",
      fieldMask: headers.get("X-Goog-FieldMask"),
      key: headers.get("X-Goog-Api-Key"),
    });
    return jsonResponse({
      id: "ChIJTuileries1",
      formattedAddress: "Jardin des Tuileries, 75001 Paris, France",
      businessStatus: "OPERATIONAL",
    });
  },
});

resetMemoryMapsUsage();
const guest = await loadOwnedPlaceAddress({
  userId: null,
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  usageStore: memoryMapsUsageStore,
  readMatch: async () => ({
    itineraryId: "bbbbbbbbbbbbbbbbbbbbbbbb",
    placeId: "ChIJTuileries1",
    matchStatus: "verified",
  }),
});
const otherUser = await loadOwnedPlaceAddress({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  usageStore: memoryMapsUsageStore,
  readMatch: async () => null,
});
const owned = await loadOwnedPlaceAddress({
  userId: "dddddddddddddddddddddddd",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  usageStore: memoryMapsUsageStore,
  fetch: async () =>
    jsonResponse({
      id: "ChIJTuileries1",
      formattedAddress: "Jardin des Tuileries, 75001 Paris, France",
      businessStatus: "OPERATIONAL",
    }),
  readMatch: async () => ({
    itineraryId: "bbbbbbbbbbbbbbbbbbbbbbbb",
    placeId: "ChIJTuileries1",
    matchStatus: "verified",
  }),
});

const publicText = JSON.stringify({ searchOk, broken, unauthorizedHttp, details, guest, otherUser, owned });
const mapsUrl = googleMapsPlaceUrl("Jardin des Tuileries", "ChIJTuileries1");

const report = {
  searchParsed: searchOk.ok && searchOk.places[0]?.id === "ChIJTuileries1",
  fieldMaskLimited:
    searchCalls[0]?.fieldMask ===
      "places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.primaryType,places.businessStatus" &&
    !searchCalls[0]?.fieldMask?.includes("*"),
  detailsMask:
    searchCalls[1]?.fieldMask === "id,formattedAddress,businessStatus" &&
    details.ok &&
    details.place.formattedAddress.includes("Paris"),
  brokenRejected: !broken.ok,
  forbiddenRejected: !unauthorizedHttp.ok,
  guestBlocked: !guest.ok && guest.code === "unauthorized",
  otherUserBlocked: !otherUser.ok && otherUser.code === "not_found",
  ownedAddress: owned.ok && owned.address.includes("Paris"),
  mapsUrl:
    mapsUrl.includes("query_place_id=ChIJTuileries1") &&
    mapsUrl.startsWith("https://www.google.com/maps/search/"),
  keyHidden: !publicText.includes("test-server-key-not-real-0001"),
};

if (previousEnabled === undefined) {
  delete process.env.GOOGLE_PLACES_ENABLED;
} else {
  process.env.GOOGLE_PLACES_ENABLED = previousEnabled;
}
if (previousKey === undefined) {
  delete process.env.GOOGLE_MAPS_SERVER_API_KEY;
} else {
  process.env.GOOGLE_MAPS_SERVER_API_KEY = previousKey;
}

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
