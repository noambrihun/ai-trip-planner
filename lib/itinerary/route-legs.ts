import type { RouteLegRef } from "@/lib/google-maps/route-types";
import type { ItineraryActivity, ItineraryDay, ValidatedItinerary } from "@/lib/validators/itinerary-response";

const parts = ["morning", "afternoon", "evening"] as const;

export type FlattenedActivity = RouteLegRef & {
  activity: ItineraryActivity;
};

export function flattenItineraryDay(day: ItineraryDay): FlattenedActivity[] {
  return parts.flatMap((part) =>
    day[part].map((activity, index) => ({
      date: day.date,
      part,
      index,
      activity,
    })),
  );
}

export function flattenDayActivities(itinerary: ValidatedItinerary, date: string): FlattenedActivity[] {
  const day = itinerary.days.find((item) => item.date === date);
  if (!day) {
    return [];
  }

  return flattenItineraryDay(day);
}

export function findConsecutiveVerifiedPair(
  itinerary: ValidatedItinerary,
  from: RouteLegRef,
):
  | { ok: true; origin: FlattenedActivity; destination: FlattenedActivity }
  | { ok: false; code: "not_found" | "not_verified" } {
  const activities = flattenDayActivities(itinerary, from.date);
  const currentIndex = activities.findIndex(
    (item) => item.part === from.part && item.index === from.index,
  );
  if (currentIndex < 0) {
    return { ok: false, code: "not_found" };
  }

  const origin = activities[currentIndex];
  const destination = activities[currentIndex + 1];
  if (!origin || !destination) {
    return { ok: false, code: "not_found" };
  }
  if (!isVerifiedRouteActivity(origin.activity) || !isVerifiedRouteActivity(destination.activity)) {
    return { ok: false, code: "not_verified" };
  }

  return { ok: true, origin, destination };
}

export function listEligibleRouteOrigins(day: ItineraryDay): FlattenedActivity[] {
  const activities = flattenItineraryDay(day);
  const origins: FlattenedActivity[] = [];

  for (let index = 0; index < activities.length - 1; index += 1) {
    const origin = activities[index];
    const destination = activities[index + 1];
    if (!origin || !destination) {
      continue;
    }
    if (isVerifiedRouteActivity(origin.activity) && isVerifiedRouteActivity(destination.activity)) {
      origins.push(origin);
    }
  }

  return origins;
}

export function isVerifiedRouteActivity(activity: ItineraryActivity) {
  return activity.place.matchStatus === "verified" && Boolean(activity.place.placeId);
}

export function routeOriginKey(origin: Pick<RouteLegRef, "part" | "index">) {
  return `${origin.part}:${origin.index}`;
}
