import { readOwnedPlaceMatch } from "@/lib/db/place-matches";
import { consumeMapsUsage, type MapsUsageStore } from "@/lib/google-maps/maps-usage";
import { readMapsSettings, type MapsSettings } from "@/lib/google-maps/maps-settings";
import { fetchPlaceDetails, type PlacesFetch } from "@/lib/google-maps/places";

export type ShowPlaceAddressResult =
  | { ok: true; address: string }
  | { ok: false; code: "unauthorized" | "not_found" | "closed" | "unavailable" };

export async function loadOwnedPlaceAddress(input: {
  userId: string | null;
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
  fetch?: PlacesFetch;
  usageStore?: MapsUsageStore;
  readMatch?: typeof readOwnedPlaceMatch;
}): Promise<ShowPlaceAddressResult> {
  if (!input.userId) {
    return { ok: false, code: "unauthorized" };
  }

  const match = await (input.readMatch ?? readOwnedPlaceMatch)({
    tripId: input.tripId,
    userId: input.userId,
    date: input.date,
    part: input.part,
    index: input.index,
  });
  if (!match || match.matchStatus !== "verified" || !match.placeId) {
    return { ok: false, code: "not_found" };
  }

  const settings = readMapsSettings();
  if (!settings.ok || !settings.settings.enabled) {
    return { ok: false, code: "unavailable" };
  }

  const first = await consumeAndFetch(match.placeId, input, settings.settings);
  const result = first.ok || !first.retryable ? first : await consumeAndFetch(match.placeId, input, settings.settings);
  if (!result.ok) {
    return { ok: false, code: "unavailable" };
  }
  if (result.place.businessStatus === "CLOSED_PERMANENTLY") {
    return { ok: false, code: "closed" };
  }

  return { ok: true, address: result.place.formattedAddress };
}

async function consumeAndFetch(
  placeId: string,
  input: { userId: string | null; fetch?: PlacesFetch; usageStore?: MapsUsageStore },
  settings: MapsSettings,
) {
  const usage = await consumeMapsUsage(
    {
      sku: "placeDetails",
      userId: input.userId ?? "",
      settings,
    },
    input.usageStore,
  );
  if (usage !== "allowed") {
    return { ok: false as const, retryable: false };
  }
  return fetchPlaceDetails(placeId, { fetch: input.fetch });
}
