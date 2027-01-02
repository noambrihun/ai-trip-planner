import type { ItineraryActivity } from "@/lib/validators/itinerary-response";
import type { ActivityPlaceQuery, PlaceSearchContext } from "@/lib/google-maps/place-types";
import {
  resolveActivityPlaceContext,
  resolveTripPlaceContext,
  type ResolvedPlaceContext,
} from "@/lib/itinerary/place-location-context";

const genericPatterns = [
  /זמן חופשי/,
  /מנוחה/,
  /התארגנות/,
  /חזרה ל(מלון|לינה|מקום הלינה)/,
  /ארוח(ה|ת) (צהריים|ערב|בוקר)$/,
  /נסיעה$/,
  /free time/i,
  /hotel rest/i,
];

const searchableCategories = new Set([
  "attraction",
  "museum",
  "food",
  "culture",
  "nature",
  "viewpoint",
  "shopping",
  "nightlife",
  "rest",
]);

export function buildActivityPlaceQuery(
  activity: ItineraryActivity,
  context: PlaceSearchContext,
): ActivityPlaceQuery {
  const name = activity.originalName?.trim() || activity.title.trim();
  const generic = isGenericActivity(activity);
  const trip = resolveTripPlaceContext(context.destination, context.countryCode);
  const location = resolveActivityPlaceContext(activity, trip);

  if (generic) {
    return {
      searchable: false,
      query: null,
      name,
      originalName: activity.originalName,
      area: activity.area,
      category: activity.category,
    };
  }

  const parts = [
    name,
    activity.area,
    location.city,
    location.countryName ?? context.destination,
    location.countryCode,
  ].filter((part): part is string => Boolean(part && part.trim()));

  return {
    searchable: true,
    query: uniqueParts(parts).join(", "),
    name,
    originalName: activity.originalName,
    area: activity.area,
    category: activity.category,
  };
}

export function isGenericActivity(activity: ItineraryActivity) {
  const title = activity.title.trim();
  const specificName = activity.originalName?.trim() ?? "";
  if (specificName) {
    return false;
  }
  if (activity.category === "rest") {
    return true;
  }
  if (genericPatterns.some((pattern) => pattern.test(title))) {
    return true;
  }
  if (activity.category === "food" && /ארוח/.test(title)) {
    return true;
  }
  if (!searchableCategories.has(activity.category ?? "")) {
    return title.split(/\s+/).length <= 2 && !/[A-Za-z\u0590-\u05FF]{4,}/.test(title);
  }
  return false;
}

export function searchLanguageForActivity(activity: Pick<ItineraryActivity, "originalName" | "title">) {
  const source = activity.originalName?.trim() || activity.title;
  return /[A-Za-z]/.test(source) ? "en" : "he";
}

export function activitySearchContext(
  activity: ItineraryActivity,
  context: PlaceSearchContext,
): ResolvedPlaceContext {
  return resolveActivityPlaceContext(activity, resolveTripPlaceContext(context.destination, context.countryCode));
}

function uniqueParts(parts: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.trim().toLowerCase();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(part.trim());
  }
  return unique;
}
