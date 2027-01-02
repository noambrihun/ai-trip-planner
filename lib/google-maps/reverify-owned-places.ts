import { readOwnedItineraryRecord } from "@/lib/db/itineraries";
import { readPlaceMatchesForUser } from "@/lib/db/place-matches";
import { enrichSavedItineraryPlaces } from "@/lib/itinerary/enrich-itinerary-places";
import {
  listEligibleReverifyDates,
  recordReverifyAttempts,
  type PlaceReverifyLimitStore,
} from "@/lib/google-maps/place-reverify-limit";
import type { PlacesFetch } from "@/lib/google-maps/places";
import type { MapsUsageStore } from "@/lib/google-maps/maps-usage";
import type { MapsSettings } from "@/lib/google-maps/maps-settings";

export type ReverifyOwnedPlacesResult =
  | { ok: true; attempted: number; verified: number }
  | { ok: false; code: "unauthorized" | "not_found" | "unavailable" | "limited"; message: string };

const messages = {
  unauthorized: "יש להתחבר כדי לאמת מקומות מחדש.",
  not_found: "הטיול לא נמצא.",
  unavailable: "אימות המקומות אינו זמין כרגע.",
  limited: "אפשר לאמת מחדש כל יום בטיול פעם אחת בכל 24 שעות.",
} as const;

export async function reverifyOwnedUnverifiedPlaces(input: {
  userId: string | null;
  tripId: string;
  fetch?: PlacesFetch;
  usageStore?: MapsUsageStore;
  settings?: MapsSettings;
  now?: Date;
  readRecord?: typeof readOwnedItineraryRecord;
  readMatches?: typeof readPlaceMatchesForUser;
  enrich?: typeof enrichSavedItineraryPlaces;
  limitStore?: PlaceReverifyLimitStore;
}): Promise<ReverifyOwnedPlacesResult> {
  if (!input.userId) {
    return fail("unauthorized");
  }
  if (!/^[a-fA-F0-9]{24}$/.test(input.tripId)) {
    return fail("not_found");
  }

  const record = await (input.readRecord ?? readOwnedItineraryRecord)(input.tripId, input.userId);
  if (!record.ok) {
    return fail("unavailable");
  }
  if (!record.itinerary || !record.itineraryId || !record.trip) {
    return fail("not_found");
  }

  const existingMatches = await (input.readMatches ?? readPlaceMatchesForUser)(input.tripId, input.userId);
  const verifiedBefore = existingMatches.filter(
    (match) => match.matchStatus === "verified" && Boolean(match.placeId),
  ).length;
  const totalJobs = record.itinerary.days.reduce(
    (sum, day) => sum + day.morning.length + day.afternoon.length + day.evening.length,
    0,
  );
  const attempted = Math.max(0, totalJobs - verifiedBefore);
  const now = input.now ?? new Date();
  const unverifiedDates = [
    ...new Set(
      record.itinerary.days
        .filter((day) =>
          [...day.morning, ...day.afternoon, ...day.evening].some(
            (activity) => activity.place.matchStatus !== "verified" || !activity.place.placeId,
          ),
        )
        .map((day) => day.date),
    ),
  ];
  if (unverifiedDates.length === 0) {
    return { ok: true, attempted: 0, verified: 0 };
  }

  const eligibleDates = await listEligibleReverifyDates({
    tripId: input.tripId,
    dates: unverifiedDates,
    now,
    store: input.limitStore,
  });
  if (eligibleDates.length === 0) {
    return fail("limited");
  }

  await recordReverifyAttempts({
    tripId: input.tripId,
    userId: input.userId,
    dates: eligibleDates,
    now,
    store: input.limitStore,
  });

  try {
    await (input.enrich ?? enrichSavedItineraryPlaces)({
      itineraryId: record.itineraryId,
      userId: input.userId,
      tripId: input.tripId,
      itinerary: record.itinerary,
      destination: record.trip.destination,
      startedAt: Date.now(),
      fetch: input.fetch,
      usageStore: input.usageStore,
      settings: input.settings,
      now: input.now,
      onlyUnverified: true,
      existingMatches,
      allowedDates: eligibleDates,
    });
  } catch {
    return fail("unavailable");
  }

  const updatedMatches = await (input.readMatches ?? readPlaceMatchesForUser)(input.tripId, input.userId);
  const verifiedAfter = updatedMatches.filter(
    (match) => match.matchStatus === "verified" && Boolean(match.placeId),
  ).length;

  return {
    ok: true,
    attempted,
    verified: Math.max(0, verifiedAfter - verifiedBefore),
  };
}

function fail(code: keyof typeof messages): ReverifyOwnedPlacesResult {
  return { ok: false, code, message: messages[code] };
}
