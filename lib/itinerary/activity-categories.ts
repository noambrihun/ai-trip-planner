export const itineraryActivityCategories = [
  "attraction",
  "museum",
  "food",
  "culture",
  "nature",
  "viewpoint",
  "shopping",
  "nightlife",
  "rest",
  "other",
] as const;

export type ItineraryActivityCategory = (typeof itineraryActivityCategories)[number];

const categoryLabels: Record<ItineraryActivityCategory, string> = {
  attraction: "אטרקציה",
  museum: "מוזיאון",
  food: "אוכל",
  culture: "תרבות",
  nature: "טבע",
  viewpoint: "תצפית",
  shopping: "קניות",
  nightlife: "חיי לילה",
  rest: "מנוחה",
  other: "פעילות",
};

export function itineraryActivityCategoryLabel(category: ItineraryActivityCategory) {
  return categoryLabels[category];
}
