import type { ItineraryActivity } from "@/lib/validators/itinerary-response";
import type { ActivityPlaceQuery, PlaceSearchContext } from "@/lib/google-maps/place-types";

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
]);

export function buildActivityPlaceQuery(
  activity: ItineraryActivity,
  context: PlaceSearchContext,
): ActivityPlaceQuery {
  const name = activity.originalName?.trim() || activity.title.trim();
  const generic = isGenericActivity(activity);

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

  const parts = [name, activity.area, context.destination, context.countryCode].filter(
    (part): part is string => Boolean(part && part.trim()),
  );

  return {
    searchable: true,
    query: parts.join(", "),
    name,
    originalName: activity.originalName,
    area: activity.area,
    category: activity.category,
  };
}

export function isGenericActivity(activity: ItineraryActivity) {
  const title = activity.title.trim();
  if (activity.category === "rest" && !activity.originalName) {
    return true;
  }
  if (genericPatterns.some((pattern) => pattern.test(title))) {
    return true;
  }
  if (activity.category === "food" && !activity.originalName && /ארוח/.test(title)) {
    return true;
  }
  if (!activity.originalName && !searchableCategories.has(activity.category ?? "")) {
    return title.split(/\s+/).length <= 2 && !/[A-Za-z\u0590-\u05FF]{4,}/.test(title);
  }
  return false;
}
