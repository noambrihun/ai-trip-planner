import * as z from "zod";
import { requestGoogleJson, type MapsFetch } from "@/lib/google-maps/maps-http";
import { isPlaceId } from "@/lib/google-maps/places";

const locationSchema = z
  .object({
    id: z.string().trim().min(1).max(256),
    location: z.object({
      latitude: z.number(),
      longitude: z.number(),
    }),
  })
  .passthrough();

export async function fetchMapPlaceLocation(
  placeId: string,
  options?: { fetch?: MapsFetch; timeoutMs?: number; apiKey?: string },
): Promise<{ ok: true; latitude: number; longitude: number } | { ok: false }> {
  assertServerOnly();
  const apiKey = options?.apiKey ?? readServerApiKey();
  if (!apiKey || !isPlaceId(placeId)) {
    return { ok: false };
  }

  const response = await requestGoogleJson(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      fetch: options?.fetch,
      timeoutMs: options?.timeoutMs ?? 8_000,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "id,location",
      },
    },
  );
  if (!response.ok) {
    return { ok: false };
  }

  const parsed = locationSchema.safeParse(response.json);
  if (
    !parsed.success ||
    !Number.isFinite(parsed.data.location.latitude) ||
    !Number.isFinite(parsed.data.location.longitude)
  ) {
    return { ok: false };
  }

  return {
    ok: true,
    latitude: parsed.data.location.latitude,
    longitude: parsed.data.location.longitude,
  };
}

function readServerApiKey() {
  const value = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim() ?? "";
  if (value.length < 20 || /\s/.test(value)) {
    return null;
  }
  return value;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שליפת מיקום למפה זמינה רק בצד השרת.");
  }
}
