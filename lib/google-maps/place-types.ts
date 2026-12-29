export const placeMatchStatuses = [
  "verified",
  "ambiguous",
  "not_found",
  "skipped",
  "unavailable",
] as const;

export type PlaceMatchStatus = (typeof placeMatchStatuses)[number];

export type MapsSku = "textSearch" | "placeDetails";

export type PlaceAddressComponent = {
  longText: string;
  shortText: string;
  types: string[];
};

export type PlaceCandidate = {
  id: string;
  displayName: string;
  formattedAddress: string;
  addressComponents: PlaceAddressComponent[];
  latitude: number;
  longitude: number;
  types: string[];
  primaryType: string | null;
  businessStatus: string | null;
};

export type PlaceDetails = {
  id: string;
  formattedAddress: string;
  businessStatus: string | null;
};

export type PlaceSearchContext = {
  destination: string;
  countryCode: string | null;
};

export type ActivityPlaceQuery = {
  searchable: boolean;
  query: string | null;
  name: string;
  originalName: string | null;
  area: string | null;
  category: string | null;
};
