import type { RouteLegRef } from "@/lib/google-maps/route-types";
import type { ItineraryActivity, ValidatedItinerary } from "@/lib/validators/itinerary-response";

const parts = ["morning", "afternoon", "evening"] as const;

export type FlattenedActivity = RouteLegRef & {
  activity: ItineraryActivity;
};

export function flattenDayActivities(itinerary: ValidatedItinerary, date: string): FlattenedActivity[] {
  const day = itinerary.days.find((item) => item.date === date);
  if (!day) {
    return [];
  }

  return parts.flatMap((part) =>
    day[part].map((activity, index) => ({
      date,
      part,
      index,
      activity,
    })),
  );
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
  if (!isVerified(origin.activity) || !isVerified(destination.activity)) {
    return { ok: false, code: "not_verified" };
  }

  return { ok: true, origin, destination };
}

function isVerified(activity: ItineraryActivity) {
  return activity.place.matchStatus === "verified" && Boolean(activity.place.placeId);
}
