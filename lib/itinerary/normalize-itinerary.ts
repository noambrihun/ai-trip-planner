import type { PlaceMatchStatus } from "@/lib/google-maps/place-types";

export type ItineraryPlace = {
  placeId: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceFromPreviousMeters: number | null;
  travelMinutesFromPrevious: number | null;
  travelMode: string | null;
  matchStatus: PlaceMatchStatus | null;
};

export function emptyItineraryPlace(): ItineraryPlace {
  return {
    placeId: null,
    address: null,
    latitude: null,
    longitude: null,
    distanceFromPreviousMeters: null,
    travelMinutesFromPrevious: null,
    travelMode: null,
    matchStatus: null,
  };
}

export function isLegacyItineraryPayload(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.days) || value.days.length === 0) {
    return false;
  }

  const firstDay = value.days[0];
  if (!isRecord(firstDay)) {
    return false;
  }

  return isRecord(firstDay.morning) && !Array.isArray(firstDay.morning);
}

export function isCurrentItineraryPayload(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.days) || value.days.length === 0) {
    return false;
  }

  const firstDay = value.days[0];
  return isRecord(firstDay) && Array.isArray(firstDay.morning);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
