import { computeOwnedRoute, type ComputeOwnedRouteResult } from "@/lib/google-maps/compute-owned-route";
import { readItineraryForUser } from "@/lib/db/itineraries";
import { getTripForUser } from "@/lib/db/trips";
import type { MapsFetch } from "@/lib/google-maps/maps-http";
import type { RoutesSettings } from "@/lib/google-maps/routes-settings";
import type { RoutesUsageStore } from "@/lib/google-maps/routes-usage";
import { routeErrorMessages, type RouteLegRef, type RouteTravelMode } from "@/lib/google-maps/route-types";
import { readRouteGap } from "@/lib/itinerary/route-gap";
import { recommendRouteModes, type RouteRecommendDecision } from "@/lib/itinerary/route-recommend";
import { findConsecutiveVerifiedPair } from "@/lib/itinerary/route-legs";
import { readTransitButtonState } from "@/lib/itinerary/route-display";

export const missingScheduleRecommendMessage =
  "אין מספיק נתוני זמן כדי להמליץ על אמצעי תחבורה.";

export async function recommendOwnedRoute(input: {
  userId: string | null;
  tripId: string;
  date: string;
  part: RouteLegRef["part"];
  index: number;
  ipKey: string;
  fetch?: MapsFetch;
  usageStore?: RoutesUsageStore;
  now?: Date;
  settings?: RoutesSettings;
  readTrip?: typeof getTripForUser;
  readItinerary?: typeof readItineraryForUser;
  compute?: (travelMode: RouteTravelMode) => Promise<ComputeOwnedRouteResult>;
}): Promise<RouteRecommendDecision> {
  if (!input.userId) {
    return { ok: false, code: "unauthorized", message: routeErrorMessages.unauthorized };
  }

  const itinerary = await (input.readItinerary ?? readItineraryForUser)(input.tripId, input.userId);
  if (!itinerary.ok) {
    return { ok: false, code: "unavailable", message: routeErrorMessages.unavailable };
  }
  if (!itinerary.itinerary) {
    return { ok: false, code: "not_found", message: routeErrorMessages.not_found };
  }

  const pair = findConsecutiveVerifiedPair(itinerary.itinerary, {
    date: input.date,
    part: input.part,
    index: input.index,
  });
  if (!pair.ok) {
    return { ok: false, code: pair.code, message: routeErrorMessages[pair.code] };
  }

  const gap = readRouteGap(input.date, pair.origin.activity, pair.destination.activity.startTime);
  if (!gap.ok) {
    return {
      ok: true,
      recommended: false,
      travelMode: null,
      distanceMeters: null,
      durationSeconds: null,
      explanation: missingScheduleRecommendMessage,
    };
  }

  const now = input.now ?? new Date();
  const transit = readTransitButtonState(input.date, pair.origin.activity, now);
  const compute =
    input.compute ??
    ((travelMode: RouteTravelMode) =>
      computeOwnedRoute({
        userId: input.userId,
        tripId: input.tripId,
        date: input.date,
        part: input.part,
        index: input.index,
        travelMode,
        ipKey: input.ipKey,
        fetch: input.fetch,
        usageStore: input.usageStore,
        now,
        settings: input.settings,
        readTrip: input.readTrip,
        readItinerary: input.readItinerary,
      }));

  const decided = await recommendRouteModes({
    gapMinutes: gap.gapMinutes,
    transitEnabled: transit.enabled,
    compute,
  });

  if (!decided.ok) {
    return decided;
  }

  return decided;
}
