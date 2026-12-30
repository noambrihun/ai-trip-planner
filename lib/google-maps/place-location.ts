import * as z from "zod";
import { requestGoogleJson, type MapsFetch } from "@/lib/google-maps/maps-http";
import { isPlaceId } from "@/lib/google-maps/places";
import { readRoutesSettings } from "@/lib/google-maps/routes-settings";

const locationSchema = z
  .object({
    id: z.string().trim().min(1).max(256),
    location: z.object({
      latitude: z.number(),
      longitude: z.number(),
    }),
  })
  .passthrough();

export type PlaceLocationResult =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; retryable: boolean; timedOut: boolean };

export async function fetchPlaceLocation(
  placeId: string,
  options?: { fetch?: MapsFetch; timeoutMs?: number },
): Promise<PlaceLocationResult> {
  assertServerOnly();
  const settings = readRoutesSettings();
  if (!settings.ok || !settings.settings.enabled || !settings.settings.serverApiKey) {
    return { ok: false, retryable: false, timedOut: false };
  }
  if (!isPlaceId(placeId)) {
    return { ok: false, retryable: false, timedOut: false };
  }

  const response = await requestGoogleJson(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      fetch: options?.fetch,
      timeoutMs: options?.timeoutMs ?? settings.settings.requestTimeoutMs,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": settings.settings.serverApiKey,
        "X-Goog-FieldMask": "id,location",
      },
    },
  );
  if (!response.ok) {
    return { ok: false, retryable: response.retryable, timedOut: response.timedOut };
  }

  const parsed = locationSchema.safeParse(response.json);
  if (
    !parsed.success ||
    !Number.isFinite(parsed.data.location.latitude) ||
    !Number.isFinite(parsed.data.location.longitude)
  ) {
    return { ok: false, retryable: false, timedOut: false };
  }

  return {
    ok: true,
    latitude: parsed.data.location.latitude,
    longitude: parsed.data.location.longitude,
  };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שליפת מיקום זמינה רק בצד השרת.");
  }
}
