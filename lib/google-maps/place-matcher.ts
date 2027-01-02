import type {
  ActivityPlaceQuery,
  PlaceCandidate,
  PlaceMatchStatus,
  PlaceSearchContext,
} from "@/lib/google-maps/place-types";
import {
  cityNeedles,
  countryNeedles,
  locationNeedles,
  normalizePlace,
  resolveActivityPlaceContext,
  resolveTripPlaceContext,
} from "@/lib/itinerary/place-location-context";

export type PlaceMatchDecision = {
  status: PlaceMatchStatus;
  place: PlaceCandidate | null;
};

export function matchPlaceCandidates(
  query: ActivityPlaceQuery,
  candidates: readonly PlaceCandidate[],
  context: PlaceSearchContext,
): PlaceMatchDecision {
  if (!query.searchable) {
    return { status: "skipped", place: null };
  }
  if (candidates.length === 0) {
    return { status: "not_found", place: null };
  }

  const scored = candidates
    .map((candidate) => ({ candidate, score: scoreCandidate(query, candidate, context) }))
    .filter((item) => item.score >= 0)
    .sort((left, right) => right.score - left.score);

  if (scored.length === 0) {
    return { status: "not_found", place: null };
  }

  const best = scored[0];
  const second = scored[1];
  if (!best || best.score < 70) {
    return { status: "not_found", place: null };
  }
  if (second && best.score - second.score < 12) {
    return { status: "ambiguous", place: null };
  }
  if (best.candidate.businessStatus === "CLOSED_PERMANENTLY") {
    return { status: "not_found", place: null };
  }

  return { status: "verified", place: best.candidate };
}

function scoreCandidate(
  query: ActivityPlaceQuery,
  candidate: PlaceCandidate,
  context: PlaceSearchContext,
) {
  if (!hasValidLocation(candidate)) {
    return -1;
  }
  if (candidate.businessStatus === "CLOSED_PERMANENTLY") {
    return -1;
  }

  const location = resolveActivityPlaceContext(
    { area: query.area, title: query.name, originalName: query.originalName },
    resolveTripPlaceContext(context.destination, context.countryCode),
  );

  if (!countryMatches(candidate, location)) {
    return -1;
  }
  if (!cityMatches(candidate, location)) {
    return -1;
  }

  const nameScore = bestNameScore(query, candidate.displayName);
  if (nameScore < 55) {
    return -1;
  }

  let score = nameScore;
  if (query.area && containsNormalized(candidate.formattedAddress, query.area)) {
    score += 8;
  }
  if (categoryMatches(query.category, candidate)) {
    score += 10;
  }
  if (candidate.businessStatus === "OPERATIONAL" || candidate.businessStatus === null) {
    score += 4;
  }
  return score;
}

function bestNameScore(query: ActivityPlaceQuery, displayName: string) {
  const names = [query.originalName, query.name].filter((value): value is string => Boolean(value));
  return Math.max(...names.map((name) => nameSimilarity(name, displayName)), 0);
}

function nameSimilarity(left: string, right: string) {
  const a = normalizePlace(left);
  const b = normalizePlace(right);
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 100;
  }
  if (a.includes(b) || b.includes(a)) {
    return 86;
  }

  const leftTokens = tokens(a);
  const rightTokens = tokens(b);
  const overlap = [...leftTokens].filter((token) => rightTokens.has(token));
  const total = new Set([...leftTokens, ...rightTokens]).size;
  const jaccard = total === 0 ? 0 : Math.round((overlap.length / total) * 100);
  const significant = overlap.filter((token) => token.length >= 5);
  if (significant.length >= 2) {
    return Math.max(jaccard, 80);
  }
  return jaccard;
}

function tokens(value: string) {
  return new Set(value.split(" ").filter(Boolean));
}

function cityMatches(candidate: PlaceCandidate, context: ReturnType<typeof resolveActivityPlaceContext>) {
  const needles = cityNeedles(context.city);
  if (needles.length === 0) {
    return locationNeedles(context).some((needle) => addressContains(candidate, needle));
  }
  return needles.some((needle) => addressContains(candidate, needle));
}

function countryMatches(candidate: PlaceCandidate, context: ReturnType<typeof resolveActivityPlaceContext>) {
  if (context.countryCode) {
    const country = candidate.addressComponents.find((component) => component.types.includes("country"));
    if (country) {
      return country.shortText.toUpperCase() === context.countryCode.toUpperCase();
    }
  }

  const needles = countryNeedles(context);
  if (needles.length === 0) {
    return true;
  }
  return needles.some((needle) => addressContains(candidate, needle));
}

function categoryMatches(category: string | null, candidate: PlaceCandidate) {
  if (!category) {
    return true;
  }
  const types = new Set([candidate.primaryType, ...candidate.types].filter(Boolean));
  const expected = categoryTypes[category] ?? [];
  if (expected.length === 0) {
    return true;
  }
  return expected.some((type) => types.has(type));
}

const categoryTypes: Record<string, string[]> = {
  museum: ["museum"],
  food: ["restaurant", "cafe", "bakery", "meal_takeaway", "food"],
  nature: ["park", "natural_feature", "hiking_area"],
  viewpoint: ["tourist_attraction", "observation_deck", "scenic_spot"],
  shopping: ["shopping_mall", "store", "market"],
  nightlife: ["bar", "night_club", "pub"],
  attraction: ["tourist_attraction", "museum", "park", "church", "stadium"],
  culture: ["museum", "tourist_attraction", "church", "art_gallery"],
  rest: ["park", "tourist_attraction", "natural_feature"],
};

function addressContains(candidate: PlaceCandidate, needle: string) {
  const haystacks = [
    candidate.formattedAddress,
    ...candidate.addressComponents.flatMap((component) => [component.longText, component.shortText]),
  ];
  return haystacks.some((value) => containsNormalized(value, needle));
}

function hasValidLocation(candidate: PlaceCandidate) {
  return (
    candidate.formattedAddress.length > 0 &&
    Number.isFinite(candidate.latitude) &&
    Number.isFinite(candidate.longitude) &&
    Math.abs(candidate.latitude) <= 90 &&
    Math.abs(candidate.longitude) <= 180
  );
}

function containsNormalized(value: string, needle: string) {
  return normalizePlace(value).includes(normalizePlace(needle));
}
