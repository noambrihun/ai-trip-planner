"use server";

import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { loadOwnedMapPlaces } from "@/lib/google-maps/load-owned-map-places";
import type { MapDayPlaces } from "@/lib/itinerary/map-places";
import { readClientRateLimitKey } from "@/lib/security/request-identity";

export type LoadMapPlacesState = {
  day: MapDayPlaces | null;
  missingMessage: string | null;
  message: string | null;
};

export async function loadMapPlacesAction(input: {
  tripId: string;
  date: string;
  countMapLoad?: boolean;
}): Promise<LoadMapPlacesState> {
  await connection();
  const viewer = await readCurrentUser();
  const tripId = typeof input.tripId === "string" ? input.tripId : "";
  const date = typeof input.date === "string" ? input.date : "";
  const result = await loadOwnedMapPlaces({
    userId: viewer?.userId ?? null,
    tripId,
    date,
    ipKey: await readClientRateLimitKey(),
    countMapLoad: input.countMapLoad !== false,
  });

  if (!result.ok) {
    return { day: null, missingMessage: null, message: result.message };
  }

  return {
    day: result.day,
    missingMessage: result.missingMessage,
    message: null,
  };
}
