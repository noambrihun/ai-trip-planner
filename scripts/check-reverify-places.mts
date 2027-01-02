import { reverifyOwnedUnverifiedPlaces } from "../lib/google-maps/reverify-owned-places.ts";
import {
  memoryPlaceReverifyLimitStore,
  resetMemoryPlaceReverifyLimit,
} from "../lib/google-maps/place-reverify-limit.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ReadOwnedItineraryRecordResult } from "../lib/db/itineraries.ts";
import type { StoredPlaceMatch } from "../lib/db/place-matches.ts";
import type { ItineraryActivity, ValidatedItinerary } from "../lib/validators/itinerary-response.ts";

function activity(title: string, verified: boolean): ItineraryActivity {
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
      placeId: verified ? `ChIJ${title}0001` : null,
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
      title: "יום",
      summary: "סיכום",
      morning: [activity("VerifiedPlace", true), activity("MissingPlace", false)],
      afternoon: [],
      evening: [],
    },
  ],
};

const matches: StoredPlaceMatch[] = [
  {
    date: "2027-06-01",
    part: "morning",
    index: 0,
    placeId: "ChIJVerifiedPlace0001",
    matchStatus: "verified",
  },
  {
    date: "2027-06-01",
    part: "morning",
    index: 1,
    placeId: null,
    matchStatus: "not_found",
  },
];

resetMemoryPlaceReverifyLimit();
let enrichCalls = 0;
let skippedVerified = false;
const now = new Date("2027-01-02T12:00:00Z");
const readRecord = async (): Promise<ReadOwnedItineraryRecordResult> => ({
  ok: true,
  itineraryId: "cccccccccccccccccccccccc",
  itinerary,
  trip: {
    destination: "פריז",
    origin: "תל אביב",
    departureDate: new Date("2027-06-01T00:00:00Z"),
    returnDate: new Date("2027-06-01T00:00:00Z"),
    travelers: 2,
    budget: 8000,
    interests: ["museums"],
    days: 1,
  },
});

const guest = await reverifyOwnedUnverifiedPlaces({
  userId: null,
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  readRecord,
  readMatches: async () => matches,
  enrich: async () => {
    enrichCalls += 1;
  },
  limitStore: memoryPlaceReverifyLimitStore,
  now,
});

const otherUser = await reverifyOwnedUnverifiedPlaces({
  userId: "bbbbbbbbbbbbbbbbbbbbbbbb",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  readRecord: async () => ({ ok: true, itineraryId: null, itinerary: null, trip: null }),
  readMatches: async () => [],
  enrich: async () => {
    enrichCalls += 1;
  },
  limitStore: memoryPlaceReverifyLimitStore,
  now,
});

let currentMatches = [...matches];
const owned = await reverifyOwnedUnverifiedPlaces({
  userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  readRecord,
  readMatches: async () => currentMatches,
  enrich: async (input) => {
    enrichCalls += 1;
    skippedVerified = input.onlyUnverified === true && input.existingMatches?.[0]?.matchStatus === "verified";
    currentMatches = [...currentMatches];
  },
  limitStore: memoryPlaceReverifyLimitStore,
  now,
});

const secondSameDay = await reverifyOwnedUnverifiedPlaces({
  userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  readRecord,
  readMatches: async () => currentMatches,
  enrich: async () => {
    enrichCalls += 1;
  },
  limitStore: memoryPlaceReverifyLimitStore,
  now: new Date("2027-01-03T11:00:00Z"),
});

const afterWindow = await reverifyOwnedUnverifiedPlaces({
  userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  tripId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  readRecord,
  readMatches: async () => currentMatches,
  enrich: async () => {
    enrichCalls += 1;
  },
  limitStore: memoryPlaceReverifyLimitStore,
  now: new Date("2027-01-03T12:00:00Z"),
});

const report = {
  guestBlocked: !guest.ok && guest.code === "unauthorized",
  otherUserBlocked: !otherUser.ok && otherUser.code === "not_found",
  onlyUnverified: skippedVerified,
  verifiedKept: currentMatches[0]?.placeId === "ChIJVerifiedPlace0001",
  newlyVerified: owned.ok && owned.attempted === 1 && owned.verified === 0,
  enrichOnce: enrichCalls === 2,
  secondAttemptBlocked: !secondSameDay.ok && secondSameDay.code === "limited",
  allowedAfterDay: afterWindow.ok === true,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
