import { computeOwnedRoute } from "../lib/google-maps/compute-owned-route.ts";
import { memoryRoutesUsageStore, resetMemoryRoutesUsage } from "../lib/google-maps/routes-usage.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ItineraryActivity, ValidatedItinerary } from "../lib/validators/itinerary-response.ts";
import type { GetTripResult } from "../lib/db/trips.ts";
import type { ReadItineraryResult } from "../lib/db/itineraries.ts";

process.env.GOOGLE_ROUTES_ENABLED = "true";
process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";
process.env.GOOGLE_ROUTES_SITE_MONTH = "10000";
process.env.GOOGLE_ROUTES_RATE_PER_USER = "120";
process.env.GOOGLE_ROUTES_RATE_PER_TRIP = "120";

function activity(title: string, verified: boolean, endTime: string | null = "11:00"): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime,
    durationMinutes: endTime ? 60 : null,
    title,
    originalName: title,
    category: "attraction",
    area: null,
    description: "תיאור",
    highlight: null,
    whatToDo: null,
    transport: null,
    tip: null,
    sourceUrl: null,
    price: {
      availability: "unknown",
      kind: "estimate",
      scope: null,
      amount: null,
      currency: null,
      sourceUrl: null,
    },
    place: {
      ...emptyItineraryPlace(),
      placeId: verified ? `ChIJ${title.replace(/\s/g, "")}01` : null,
      matchStatus: verified ? "verified" : "not_found",
    },
  };
}

function itinerary(date: string, firstEnd: string | null = "11:00"): ValidatedItinerary {
  return {
    schemaVersion: 2,
    tripSummary: "סיכום",
    tripNotes: null,
    days: [
      {
        date,
        title: "יום",
        summary: "סיכום",
        morning: [activity("Origin", true, firstEnd), activity("Destination", true)],
        afternoon: [],
        evening: [],
      },
    ],
  };
}

const tripOk = async (): Promise<GetTripResult> => ({
  ok: true,
  trip: {
    id: "aaaaaaaaaaaaaaaaaaaaaaaa",
    destination: "פראג",
    origin: "תל אביב",
    originCityCode: "TLV",
    destinationCityCode: "PRG",
    departureDate: new Date("2027-06-01T00:00:00Z"),
    returnDate: new Date("2027-06-14T00:00:00Z"),
    travelers: 2,
    budget: 8000,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
});

const missingTrip = async (): Promise<GetTripResult> => ({ ok: true, trip: null });

function readItinerary(date: string, firstEnd: string | null = "11:00") {
  return async (): Promise<ReadItineraryResult> => ({
    ok: true,
    itinerary: itinerary(date, firstEnd),
    trip: {
      destination: "פראג",
      origin: "תל אביב",
      departureDate: new Date("2027-06-01T00:00:00Z"),
      returnDate: new Date("2027-06-14T00:00:00Z"),
      travelers: 2,
      budget: 8000,
      interests: ["attractions"],
      days: 14,
    },
  });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

resetMemoryRoutesUsage();
const guest = await computeOwnedRoute({
  userId: null,
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "WALK",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  readTrip: tripOk,
  readItinerary: readItinerary("2027-06-01"),
});

const otherUser = await computeOwnedRoute({
  userId: "bbbbbbbbbbbbbbbbbbbbbbbb",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "WALK",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  readTrip: missingTrip,
  readItinerary: readItinerary("2027-06-01"),
});

const walk = await computeOwnedRoute({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "WALK",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  now: new Date("2026-12-30T12:00:00Z"),
  readTrip: tripOk,
  readItinerary: readItinerary("2027-06-01"),
  fetch: async () => jsonResponse({ routes: [{ distanceMeters: 800, duration: "600s" }] }),
});

const missingEnd = await computeOwnedRoute({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "TRANSIT",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  now: new Date("2026-12-30T12:00:00Z"),
  readTrip: tripOk,
  readItinerary: readItinerary("2027-06-01", null),
  fetch: async () => jsonResponse({}),
});

let transitDeparture: string | null = null as string | null;
const transit = await computeOwnedRoute({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-03-30",
  part: "morning",
  index: 0,
  travelMode: "TRANSIT",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  now: new Date("2026-12-30T12:00:00Z"),
  readTrip: tripOk,
  readItinerary: readItinerary("2027-03-30"),
  fetch: async (url, init) => {
    const href = String(url);
    if (href.includes("/places/")) {
      return jsonResponse({
        id: "ChIJOrigin01",
        location: { latitude: 50.08, longitude: 14.43 },
      });
    }
    if (href.includes("timezone")) {
      return jsonResponse({ status: "OK", timeZoneId: "Europe/Prague" });
    }
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    transitDeparture = typeof body.departureTime === "string" ? body.departureTime : null;
    return jsonResponse({ routes: [{ distanceMeters: 1500, duration: "720s" }] });
  },
});

const tooFar = await computeOwnedRoute({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "TRANSIT",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  now: new Date("2026-12-30T12:00:00Z"),
  readTrip: tripOk,
  readItinerary: readItinerary("2027-06-01"),
  fetch: async (url) => {
    const href = String(url);
    if (href.includes("/places/")) {
      return jsonResponse({
        id: "ChIJOrigin01",
        location: { latitude: 50.08, longitude: 14.43 },
      });
    }
    if (href.includes("timezone")) {
      return jsonResponse({ status: "OK", timeZoneId: "Europe/Prague" });
    }
    return jsonResponse({ routes: [{ distanceMeters: 1, duration: "1s" }] });
  },
});

const network = await computeOwnedRoute({
  userId: "cccccccccccccccccccccccc",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  part: "morning",
  index: 0,
  travelMode: "DRIVE",
  ipKey: "ip-a",
  usageStore: memoryRoutesUsageStore,
  now: new Date("2026-12-30T12:00:00Z"),
  readTrip: tripOk,
  readItinerary: readItinerary("2027-06-01"),
  fetch: async () => {
    throw new Error("network");
  },
});

const report = {
  guestBlocked: !guest.ok && guest.code === "unauthorized",
  otherUserBlocked: !otherUser.ok && otherUser.code === "not_found",
  walkOk: walk.ok && walk.distanceMeters === 800 && walk.durationSeconds === 600,
  missingEndBlocked: !missingEnd.ok && missingEnd.code === "missing_end_time",
  transitUsesTripTime: transit.ok && transitDeparture === "2027-03-30T09:00:00Z",
  tooFarBlocked: !tooFar.ok && tooFar.code === "transit_window",
  networkFailed: !network.ok && (network.code === "unavailable" || network.code === "timeout"),
  noCurrentTimeFallback:
    typeof transitDeparture === "string" && transitDeparture.slice(0, 10) !== "2026-12-30",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
