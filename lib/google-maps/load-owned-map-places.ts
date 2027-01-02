import { readItineraryForUser } from "@/lib/db/itineraries";
import { fetchMapPlaceLocation } from "@/lib/google-maps/fetch-map-place-location";
import type { MapsFetch } from "@/lib/google-maps/maps-http";
import {
  consumeMapRateLimit,
  recordMapUsage,
  type MapUsageStore,
} from "@/lib/google-maps/map-usage";
import {
  listDayMapCandidates,
  missingMapPlacesMessage,
  type MapDayPlaces,
  type MapPlaceMarker,
} from "@/lib/itinerary/map-places";

export type LoadOwnedMapPlacesResult =
  | { ok: true; day: MapDayPlaces; missingMessage: string | null }
  | { ok: false; code: "unauthorized" | "not_found" | "rate_limited" | "unavailable"; message: string };

const messages = {
  unauthorized: "יש להתחבר כדי להציג את המפה.",
  not_found: "הטיול או היום לא נמצאו.",
  rate_limited: "נשלחו יותר מדי בקשות מפה בזמן קצר. נסו שוב בעוד כמה דקות.",
  unavailable: "לא ניתן לטעון את המפה כרגע.",
} as const;

export async function loadOwnedMapPlaces(input: {
  userId: string | null;
  tripId: string;
  date: string;
  ipKey: string;
  countMapLoad?: boolean;
  fetch?: MapsFetch;
  usageStore?: MapUsageStore;
  now?: Date;
  readItinerary?: typeof readItineraryForUser;
  fetchLocation?: typeof fetchMapPlaceLocation;
}): Promise<LoadOwnedMapPlacesResult> {
  if (!input.userId) {
    return fail("unauthorized");
  }
  if (!/^[a-fA-F0-9]{24}$/.test(input.tripId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return fail("not_found");
  }

  const itinerary = await (input.readItinerary ?? readItineraryForUser)(input.tripId, input.userId);
  if (!itinerary.ok) {
    return fail("unavailable");
  }
  if (!itinerary.itinerary) {
    return fail("not_found");
  }

  const day = itinerary.itinerary.days.find((item) => item.date === input.date);
  if (!day) {
    return fail("not_found");
  }

  const rate = await consumeMapRateLimit(
    { userId: input.userId, ipKey: input.ipKey, now: input.now },
    input.usageStore,
  );
  if (rate !== "allowed") {
    return fail(rate === "rate_limited" ? "rate_limited" : "unavailable");
  }

  if (input.countMapLoad !== false) {
    await recordMapUsage("mapLoads", { now: input.now, store: input.usageStore });
  }

  const candidates = listDayMapCandidates(day);
  const locationByPlaceId = new Map<string, { latitude: number; longitude: number }>();
  const markers: MapPlaceMarker[] = [];
  let missingCount = 0;

  for (const candidate of candidates) {
    if (!candidate.verified || !candidate.placeId) {
      missingCount += 1;
      continue;
    }

    let location = locationByPlaceId.get(candidate.placeId);
    if (!location) {
      await recordMapUsage("placeDetails", { now: input.now, store: input.usageStore });
      const fetched = await (input.fetchLocation ?? fetchMapPlaceLocation)(candidate.placeId, {
        fetch: input.fetch,
      });
      if (!fetched.ok) {
        missingCount += 1;
        continue;
      }
      location = { latitude: fetched.latitude, longitude: fetched.longitude };
      locationByPlaceId.set(candidate.placeId, location);
    }

    markers.push({
      visitNumber: candidate.visitNumber,
      title: candidate.title,
      timeLabel: candidate.timeLabel,
      placeId: candidate.placeId,
      latitude: location.latitude,
      longitude: location.longitude,
    });
  }

  return {
    ok: true,
    day: {
      date: day.date,
      markers,
      activities: candidates,
      missingCount,
      totalCount: candidates.length,
    },
    missingMessage: missingMapPlacesMessage(missingCount, candidates.length),
  };
}

function fail(code: keyof typeof messages): LoadOwnedMapPlacesResult {
  return { ok: false, code, message: messages[code] };
}
