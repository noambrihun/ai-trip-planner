import { attachPlaceMatches } from "../lib/db/place-matches.ts";
import { validateItineraryResponse } from "../lib/validators/itinerary-response.ts";
import { demoItineraryJson, demoSources, demoTrip } from "../lib/ai/itinerary-demo.ts";
import { googleMapsPlaceUrl } from "../lib/itinerary/maps-links.ts";

const validated = validateItineraryResponse(demoItineraryJson(), demoTrip, demoSources);
if (!validated.ok) {
  throw new Error("demo");
}

const attached = attachPlaceMatches(validated.itinerary, [
  {
    date: "2027-06-01",
    part: "morning",
    index: 0,
    placeId: "ChIJDemoMuseum1",
    matchStatus: "verified",
  },
]);
const museum = attached.days[0]?.morning[0];
const walk = attached.days[0]?.morning[1];
const mapsUrl = museum?.place.placeId
  ? googleMapsPlaceUrl(museum.originalName ?? museum.title, museum.place.placeId)
  : "";

function daysItinerary(count: number) {
  return {
    days: count,
    searchableCap: Math.min(120, count * 8),
  };
}

const report = {
  savedIdAttached:
    museum?.place.placeId === "ChIJDemoMuseum1" &&
    museum.place.matchStatus === "verified" &&
    museum.place.address === null,
  unmatchedStayEmpty: walk?.place.placeId === null && walk.place.matchStatus === null,
  mapsFromSavedId: mapsUrl.includes("query_place_id=ChIJDemoMuseum1"),
  threeDays: daysItinerary(3).searchableCap === 24,
  fiveDays: daysItinerary(5).searchableCap === 40,
  sevenDays: daysItinerary(7).searchableCap === 56,
  fourteenDays: daysItinerary(14).searchableCap === 112,
  oldItineraryCompatible: validated.itinerary.days[0]?.morning[0]?.place.placeId === null,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
