import { loadOwnedMapPlaces } from "../lib/google-maps/load-owned-map-places.ts";
import { memoryMapUsageStore, resetMemoryMapUsage } from "../lib/google-maps/map-usage.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ReadItineraryResult } from "../lib/db/itineraries.ts";
import type { ItineraryActivity, ValidatedItinerary } from "../lib/validators/itinerary-response.ts";

function activity(title: string, verified: boolean, placeId?: string): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime: "11:00",
    durationMinutes: 60,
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
      placeId: verified ? (placeId ?? `ChIJ${title.replace(/\s/g, "")}01`) : null,
      matchStatus: verified ? "verified" : "not_found",
    },
  };
}

const itinerary: ValidatedItinerary = {
  schemaVersion: 2,
  tripSummary: "סיכום",
  tripNotes: null,
  days: [
    {
      date: "2027-06-01",
      title: "יום 1",
      summary: "סיכום",
      morning: [activity("Alpha", true), activity("Beta", false), activity("AlphaCopy", true, "ChIJAlpha01")],
      afternoon: [],
      evening: [activity("Gamma", true)],
    },
    {
      date: "2027-06-02",
      title: "יום 2",
      summary: "סיכום",
      morning: [activity("Delta", true)],
      afternoon: [],
      evening: [],
    },
  ],
};

const readOwned = async (): Promise<ReadItineraryResult> => ({
  ok: true,
  itinerary,
  trip: {
    destination: "ליסבון",
    origin: "תל אביב",
    departureDate: new Date("2027-06-01T00:00:00Z"),
    returnDate: new Date("2027-06-02T00:00:00Z"),
    travelers: 2,
    budget: 8000,
    interests: ["attractions"],
    days: 2,
  },
});

const readMissing = async (): Promise<ReadItineraryResult> => ({
  ok: true,
  itinerary: null,
  trip: null,
});

resetMemoryMapUsage();
const fetched: string[] = [];
const fetchLocation = async (placeId: string) => {
  fetched.push(placeId);
  if (placeId === "ChIJGamma01") {
    return { ok: false as const };
  }
  return { ok: true as const, latitude: 38.7, longitude: -9.1 };
};

const guest = await loadOwnedMapPlaces({
  userId: null,
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  ipKey: "ip-a",
  usageStore: memoryMapUsageStore,
  readItinerary: readOwned,
  fetchLocation,
});

const otherUser = await loadOwnedMapPlaces({
  userId: "bbbbbbbbbbbbbbbbbbbbbbbb",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  ipKey: "ip-a",
  usageStore: memoryMapUsageStore,
  readItinerary: readMissing,
  fetchLocation,
});

const dayOne = await loadOwnedMapPlaces({
  userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-01",
  ipKey: "ip-a",
  usageStore: memoryMapUsageStore,
  readItinerary: readOwned,
  fetchLocation,
});

const dayOneFetches = [...fetched];
const dayTwo = await loadOwnedMapPlaces({
  userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  date: "2027-06-02",
  ipKey: "ip-a",
  countMapLoad: false,
  usageStore: memoryMapUsageStore,
  readItinerary: readOwned,
  fetchLocation,
});

const report = {
  guestBlocked: !guest.ok && guest.code === "unauthorized",
  otherUserBlocked: !otherUser.ok && otherUser.code === "not_found",
  onlySelectedDay:
    dayOne.ok &&
    dayOne.day.date === "2027-06-01" &&
    dayOneFetches.every((placeId) => placeId !== "ChIJDelta01"),
  duplicatePlaceFetchedOnce: dayOneFetches.filter((placeId) => placeId === "ChIJAlpha01").length === 1,
  keepsVisitNumbers:
    dayOne.ok &&
    dayOne.day.markers.map((marker) => marker.visitNumber).join(",") === "1,3",
  missingExplained:
    dayOne.ok &&
    dayOne.day.missingCount === 2 &&
    dayOne.missingMessage === "חלק מהאטרקציות אינן זמינות במפה. מוצגות 2 מתוך 4.",
  secondDayLoaded: dayTwo.ok && dayTwo.day.markers[0]?.title === "Delta",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
