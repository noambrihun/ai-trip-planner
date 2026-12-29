import type {
  ActivityPlaceQuery,
  PlaceCandidate,
  PlaceMatchStatus,
  PlaceSearchContext,
} from "@/lib/google-maps/place-types";

const cityAliases: Record<string, string[]> = {
  פריז: ["paris"],
  אתונה: ["athens", "athina"],
  רומא: ["rome", "roma"],
  ברצלונה: ["barcelona"],
  לונדון: ["london"],
  מדריד: ["madrid"],
  ברלין: ["berlin"],
  וינה: ["vienna", "wien"],
  אמסטרדם: ["amsterdam"],
  ליסבון: ["lisbon", "lisboa"],
  פראג: ["prague", "praha"],
  בודפשט: ["budapest"],
  ניויורק: ["new york"],
};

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
  if (!countryMatches(candidate, context.countryCode)) {
    return -1;
  }
  if (!cityMatches(candidate, context.destination)) {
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
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 100;
  }
  if (a.includes(b) || b.includes(a)) {
    return 86;
  }

  const leftTokens = new Set(a.split(" ").filter(Boolean));
  const rightTokens = new Set(b.split(" ").filter(Boolean));
  const overlap = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const total = new Set([...leftTokens, ...rightTokens]).size;
  return total === 0 ? 0 : Math.round((overlap / total) * 100);
}

function cityMatches(candidate: PlaceCandidate, destination: string) {
  const needles = destinationNeedles(destination);
  if (needles.length === 0) {
    return false;
  }

  const haystacks = [
    candidate.formattedAddress,
    ...candidate.addressComponents.flatMap((component) => [component.longText, component.shortText]),
  ];

  return needles.some((needle) => haystacks.some((value) => containsNormalized(value, needle)));
}

function countryMatches(candidate: PlaceCandidate, countryCode: string | null) {
  if (!countryCode) {
    return true;
  }
  const country = candidate.addressComponents.find((component) => component.types.includes("country"));
  if (!country) {
    return true;
  }
  return country.shortText.toUpperCase() === countryCode.toUpperCase();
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
  attraction: ["tourist_attraction", "museum", "park", "church"],
  culture: ["museum", "tourist_attraction", "church", "art_gallery"],
};

function destinationNeedles(destination: string) {
  const normalized = normalize(destination);
  const aliases = cityAliases[destination.trim()] ?? cityAliases[normalized] ?? [];
  return [normalized, ...aliases.map((alias) => normalize(alias))].filter(Boolean);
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
  return normalize(value).includes(normalize(needle));
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
