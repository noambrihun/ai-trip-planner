import { matchPlaceCandidates } from "../lib/google-maps/place-matcher.ts";
import { buildActivityPlaceQuery, isGenericActivity } from "../lib/itinerary/place-query.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import { googleMapsSearchUrl } from "../lib/itinerary/maps-links.ts";
import type { ItineraryActivity } from "../lib/validators/itinerary-response.ts";
import type { PlaceCandidate } from "../lib/google-maps/place-types.ts";

function activity(input: Partial<ItineraryActivity> & Pick<ItineraryActivity, "title">): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime: null,
    durationMinutes: null,
    originalName: null,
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
    place: emptyItineraryPlace(),
    ...input,
  };
}

function candidate(input: Partial<PlaceCandidate> & Pick<PlaceCandidate, "id" | "displayName" | "formattedAddress">): PlaceCandidate {
  return {
    addressComponents: [
      { longText: "Paris", shortText: "Paris", types: ["locality"] },
      { longText: "France", shortText: "FR", types: ["country"] },
    ],
    latitude: 48.86,
    longitude: 2.33,
    types: ["tourist_attraction", "park"],
    primaryType: "park",
    businessStatus: "OPERATIONAL",
    ...input,
  };
}

const tuileries = activity({
  title: "גני טווילרי",
  originalName: "Jardin des Tuileries",
  category: "nature",
  area: "הרובע הראשון",
});
const query = buildActivityPlaceQuery(tuileries, { destination: "פריז", countryCode: "FR" });
const full = matchPlaceCandidates(
  query,
  [
    candidate({
      id: "ChIJTuileries1",
      displayName: "Jardin des Tuileries",
      formattedAddress: "Jardin des Tuileries, 75001 Paris, France",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const otherCountry = matchPlaceCandidates(
  query,
  [
    candidate({
      id: "ChIJOtherCountry",
      displayName: "Jardin des Tuileries",
      formattedAddress: "Jardin des Tuileries, Montreal, Canada",
      addressComponents: [
        { longText: "Montreal", shortText: "Montreal", types: ["locality"] },
        { longText: "Canada", shortText: "CA", types: ["country"] },
      ],
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const sameName = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({ title: "קפה מרכזי", originalName: "Cafe Central", category: "food" }),
    { destination: "פריז", countryCode: "FR" },
  ),
  [
    candidate({
      id: "ChIJCafeOne111",
      displayName: "Cafe Central",
      formattedAddress: "1 Rue A, Paris, France",
      types: ["cafe"],
      primaryType: "cafe",
    }),
    candidate({
      id: "ChIJCafeTwo222",
      displayName: "Cafe Central",
      formattedAddress: "2 Rue B, Paris, France",
      types: ["cafe"],
      primaryType: "cafe",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const localName = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({ title: "הקולוסאום", originalName: "Colosseo", category: "attraction" }),
    { destination: "רומא", countryCode: "IT" },
  ),
  [
    candidate({
      id: "ChIJColosseo11",
      displayName: "Colosseo",
      formattedAddress: "Piazza del Colosseo, Roma, Italia",
      addressComponents: [
        { longText: "Roma", shortText: "Roma", types: ["locality"] },
        { longText: "Italia", shortText: "IT", types: ["country"] },
      ],
      types: ["tourist_attraction"],
      primaryType: "tourist_attraction",
    }),
  ],
  { destination: "רומא", countryCode: "IT" },
);
const closed = matchPlaceCandidates(
  query,
  [
    candidate({
      id: "ChIJClosed1111",
      displayName: "Jardin des Tuileries",
      formattedAddress: "Jardin des Tuileries, 75001 Paris, France",
      businessStatus: "CLOSED_PERMANENTLY",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const rest = activity({ title: "חזרה רגועה", category: "rest" });
const lunch = activity({ title: "ארוחת צהריים", category: "food" });
const restWithPlace = activity({
  title: "מנוחה בגן העיר",
  originalName: "City Park Garden",
  category: "rest",
  area: "מרכז העיר",
});
const stadium = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({
      title: "אצטדיון העיר",
      originalName: "City Football Stadium",
      category: "attraction",
    }),
    { destination: "פריז", countryCode: "FR" },
  ),
  [
    candidate({
      id: "ChIJStadium001",
      displayName: "City Football Stadium",
      formattedAddress: "1 Avenue du Stade, Paris, France",
      types: ["stadium", "tourist_attraction"],
      primaryType: "stadium",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const museum = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({
      title: "מוזיאון העיר",
      originalName: "City Fine Arts Museum",
      category: "museum",
    }),
    { destination: "פריז", countryCode: "FR" },
  ),
  [
    candidate({
      id: "ChIJMuseum0001",
      displayName: "City Fine Arts Museum",
      formattedAddress: "10 Rue du Musee, Paris, France",
      types: ["museum"],
      primaryType: "museum",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);
const countryDestination = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({
      title: "מוזיאון העיר",
      originalName: "City Fine Arts Museum",
      category: "museum",
    }),
    { destination: "צרפת", countryCode: null },
  ),
  [
    candidate({
      id: "ChIJMuseum0002",
      displayName: "City Fine Arts Museum",
      formattedAddress: "10 Rue du Musee, Paris, France",
      types: ["museum"],
      primaryType: "museum",
    }),
  ],
  { destination: "צרפת", countryCode: null },
);
const wrongCity = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({
      title: "מוזיאון העיר",
      originalName: "City Fine Arts Museum",
      category: "museum",
      area: "פורטו",
    }),
    { destination: "ליסבון", countryCode: "PT" },
  ),
  [
    candidate({
      id: "ChIJWrongCity1",
      displayName: "City Fine Arts Museum",
      formattedAddress: "Rua do Museu, Lisbon, Portugal",
      addressComponents: [
        { longText: "Lisbon", shortText: "Lisbon", types: ["locality"] },
        { longText: "Portugal", shortText: "PT", types: ["country"] },
      ],
      types: ["museum"],
      primaryType: "museum",
    }),
  ],
  { destination: "ליסבון", countryCode: "PT" },
);
const stadiumVsMuseum = matchPlaceCandidates(
  buildActivityPlaceQuery(
    activity({
      title: "אצטדיון העיר",
      originalName: "City Football Stadium",
      category: "attraction",
    }),
    { destination: "פריז", countryCode: "FR" },
  ),
  [
    candidate({
      id: "ChIJCityMuseum",
      displayName: "City Football Museum",
      formattedAddress: "2 Avenue du Musee, Paris, France",
      types: ["museum"],
      primaryType: "museum",
    }),
  ],
  { destination: "פריז", countryCode: "FR" },
);

const report = {
  queryBuilt: query.searchable && query.query?.includes("Jardin des Tuileries") === true && query.query.includes("פריז"),
  fullMatch: full.status === "verified" && full.place?.id === "ChIJTuileries1",
  otherCountryRejected: otherCountry.status === "not_found",
  sameNameAmbiguous: sameName.status === "ambiguous",
  localNameMatch: localName.status === "verified",
  closedRejected: closed.status === "not_found",
  restSkipped: isGenericActivity(rest) && buildActivityPlaceQuery(rest, { destination: "פריז", countryCode: null }).searchable === false,
  lunchSkipped: isGenericActivity(lunch),
  restWithPlaceSearched:
    isGenericActivity(restWithPlace) === false &&
    buildActivityPlaceQuery(restWithPlace, { destination: "פריז", countryCode: "FR" }).searchable === true,
  stadiumMatched: stadium.status === "verified" && stadium.place?.id === "ChIJStadium001",
  museumMatched: museum.status === "verified" && museum.place?.id === "ChIJMuseum0001",
  countryDestinationMatched: countryDestination.status === "verified",
  wrongCityRejected: wrongCity.status === "not_found",
  stadiumNotConfusedWithMuseum: stadiumVsMuseum.status === "not_found",
  missingNotFound: matchPlaceCandidates(query, [], { destination: "פריז", countryCode: "FR" }).status === "not_found",
  manualSearchUrl: googleMapsSearchUrl("City Park Garden, Paris").includes("query=City+Park+Garden"),
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
