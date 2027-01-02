import * as z from "zod";
import { readMapsSettings } from "@/lib/google-maps/maps-settings";
import type { PlaceCandidate, PlaceDetails } from "@/lib/google-maps/place-types";

const searchFieldMask =
  "places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.primaryType,places.businessStatus";
const detailsFieldMask = "id,formattedAddress,businessStatus";
const searchUrl = "https://places.googleapis.com/v1/places:searchText";

const localizedTextSchema = z
  .object({
    text: z.string().trim().min(1),
    languageCode: z.string().optional(),
  })
  .passthrough();

const addressComponentSchema = z
  .object({
    longText: z.string().optional(),
    shortText: z.string().optional(),
    types: z.array(z.string()).optional(),
  })
  .passthrough();

const searchPlaceSchema = z
  .object({
    id: z.string().trim().min(1).max(256),
    displayName: localizedTextSchema.optional(),
    formattedAddress: z.string().trim().min(1).optional(),
    addressComponents: z.array(addressComponentSchema).optional(),
    location: z
      .object({
        latitude: z.number(),
        longitude: z.number(),
      })
      .optional(),
    types: z.array(z.string()).optional(),
    primaryType: z.string().optional(),
    businessStatus: z.string().optional(),
  })
  .passthrough();

const searchResponseSchema = z
  .object({
    places: z.array(searchPlaceSchema).optional(),
  })
  .passthrough();

const detailsResponseSchema = z
  .object({
    id: z.string().trim().min(1).max(256),
    formattedAddress: z.string().trim().min(1),
    businessStatus: z.string().optional(),
  })
  .passthrough();

export type PlacesFetch = typeof fetch;

export type PlaceSearchResult =
  | { ok: true; places: PlaceCandidate[] }
  | { ok: false; retryable: boolean };

export type PlaceDetailsResult =
  | { ok: true; place: PlaceDetails }
  | { ok: false; retryable: boolean };

export async function searchPlacesText(
  query: string,
  options?: {
    fetch?: PlacesFetch;
    regionCode?: string | null;
    languageCode?: "he" | "en";
    timeoutMs?: number;
  },
): Promise<PlaceSearchResult> {
  assertServerOnly();
  const settings = readMapsSettings();
  if (!settings.ok || !settings.settings.enabled || !settings.settings.serverApiKey) {
    return { ok: false, retryable: false };
  }

  const body: Record<string, unknown> = {
    textQuery: query,
    pageSize: 5,
    languageCode: options?.languageCode ?? "he",
  };
  if (options?.regionCode) {
    body.regionCode = options.regionCode;
  }

  const response = await postGoogle(searchUrl, settings.settings.serverApiKey, searchFieldMask, body, {
    fetch: options?.fetch,
    timeoutMs: options?.timeoutMs ?? settings.settings.requestTimeoutMs,
  });
  if (!response.ok) {
    return response;
  }

  const parsed = searchResponseSchema.safeParse(response.json);
  if (!parsed.success) {
    return { ok: false, retryable: false };
  }

  return {
    ok: true,
    places: (parsed.data.places ?? []).flatMap((place) => {
      const candidate = toCandidate(place);
      return candidate ? [candidate] : [];
    }),
  };
}

export async function fetchPlaceDetails(
  placeId: string,
  options?: { fetch?: PlacesFetch; timeoutMs?: number },
): Promise<PlaceDetailsResult> {
  assertServerOnly();
  const settings = readMapsSettings();
  if (!settings.ok || !settings.settings.enabled || !settings.settings.serverApiKey) {
    return { ok: false, retryable: false };
  }
  if (!isPlaceId(placeId)) {
    return { ok: false, retryable: false };
  }

  const response = await getGoogle(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    settings.settings.serverApiKey,
    detailsFieldMask,
    {
      fetch: options?.fetch,
      timeoutMs: options?.timeoutMs ?? settings.settings.requestTimeoutMs,
    },
  );
  if (!response.ok) {
    return response;
  }

  const parsed = detailsResponseSchema.safeParse(response.json);
  if (!parsed.success) {
    return { ok: false, retryable: false };
  }

  return {
    ok: true,
    place: {
      id: parsed.data.id,
      formattedAddress: parsed.data.formattedAddress,
      businessStatus: parsed.data.businessStatus ?? null,
    },
  };
}

export function isPlaceId(value: string) {
  return /^[A-Za-z0-9_-]{8,256}$/.test(value);
}

async function postGoogle(
  url: string,
  apiKey: string,
  fieldMask: string,
  body: Record<string, unknown>,
  options: { fetch?: PlacesFetch; timeoutMs: number },
) {
  return requestGoogle(url, apiKey, fieldMask, options, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

async function getGoogle(
  url: string,
  apiKey: string,
  fieldMask: string,
  options: { fetch?: PlacesFetch; timeoutMs: number },
) {
  return requestGoogle(url, apiKey, fieldMask, options, { method: "GET" });
}

async function requestGoogle(
  url: string,
  apiKey: string,
  fieldMask: string,
  options: { fetch?: PlacesFetch; timeoutMs: number },
  init: { method: "GET" | "POST"; body?: string },
): Promise<{ ok: true; json: unknown } | { ok: false; retryable: boolean }> {
  const fetchImpl = options.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: init.method,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": fieldMask,
      },
      body: init.body,
      signal: controller.signal,
    });

    if (response.status === 429 || response.status === 503) {
      return { ok: false, retryable: true };
    }
    if (!response.ok) {
      return { ok: false, retryable: false };
    }

    try {
      return { ok: true, json: await response.json() };
    } catch {
      return { ok: false, retryable: false };
    }
  } catch {
    return { ok: false, retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

function toCandidate(place: z.output<typeof searchPlaceSchema>): PlaceCandidate | null {
  const displayName = place.displayName?.text.trim() ?? "";
  const formattedAddress = place.formattedAddress?.trim() ?? "";
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  if (
    !displayName ||
    !formattedAddress ||
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }

  return {
    id: place.id,
    displayName,
    formattedAddress,
    addressComponents: (place.addressComponents ?? []).map((component) => ({
      longText: component.longText?.trim() ?? "",
      shortText: component.shortText?.trim() ?? "",
      types: component.types ?? [],
    })),
    latitude,
    longitude,
    types: place.types ?? [],
    primaryType: place.primaryType ?? null,
    businessStatus: place.businessStatus ?? null,
  };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שירות המקומות זמין רק בצד השרת.");
  }
}
