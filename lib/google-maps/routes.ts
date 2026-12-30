import * as z from "zod";
import { requestGoogleJson, type MapsFetch } from "@/lib/google-maps/maps-http";
import { isPlaceId } from "@/lib/google-maps/places";
import { readRoutesSettings } from "@/lib/google-maps/routes-settings";
import type { RouteTravelMode } from "@/lib/google-maps/route-types";

const computeUrl = "https://routes.googleapis.com/directions/v2:computeRoutes";
const fieldMask = "routes.distanceMeters,routes.duration";

const routeSchema = z
  .object({
    distanceMeters: z.number().int().nonnegative(),
    duration: z.string().trim().min(2),
  })
  .passthrough();

const responseSchema = z
  .object({
    routes: z.array(routeSchema).optional(),
  })
  .passthrough();

export type ComputeRouteResult =
  | { ok: true; distanceMeters: number; durationSeconds: number }
  | { ok: false; retryable: boolean; timedOut: boolean; code: "no_route" | "unavailable" | "timeout" };

export async function computeRoute(
  input: {
    originPlaceId: string;
    destinationPlaceId: string;
    travelMode: RouteTravelMode;
    departureTime?: string;
  },
  options?: { fetch?: MapsFetch; timeoutMs?: number },
): Promise<ComputeRouteResult> {
  assertServerOnly();
  const settings = readRoutesSettings();
  if (!settings.ok || !settings.settings.enabled || !settings.settings.serverApiKey) {
    return { ok: false, retryable: false, timedOut: false, code: "unavailable" };
  }
  if (!isPlaceId(input.originPlaceId) || !isPlaceId(input.destinationPlaceId)) {
    return { ok: false, retryable: false, timedOut: false, code: "unavailable" };
  }
  if (input.travelMode === "TRANSIT" && !input.departureTime) {
    return { ok: false, retryable: false, timedOut: false, code: "unavailable" };
  }

  const body: Record<string, unknown> = {
    origin: { placeId: input.originPlaceId },
    destination: { placeId: input.destinationPlaceId },
    travelMode: input.travelMode,
    languageCode: "he",
    units: "METRIC",
  };
  if (input.travelMode === "DRIVE") {
    body.routingPreference = "TRAFFIC_UNAWARE";
  }
  if (input.travelMode === "TRANSIT") {
    body.departureTime = input.departureTime;
  }

  const response = await requestGoogleJson(computeUrl, {
    fetch: options?.fetch,
    timeoutMs: options?.timeoutMs ?? settings.settings.requestTimeoutMs,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": settings.settings.serverApiKey,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    return {
      ok: false,
      retryable: response.retryable,
      timedOut: response.timedOut,
      code: response.timedOut ? "timeout" : "unavailable",
    };
  }

  const parsed = responseSchema.safeParse(response.json);
  const route = parsed.success ? parsed.data.routes?.[0] : undefined;
  if (!route) {
    return { ok: false, retryable: false, timedOut: false, code: "no_route" };
  }

  const durationSeconds = parseDurationSeconds(route.duration);
  if (durationSeconds === null) {
    return { ok: false, retryable: false, timedOut: false, code: "unavailable" };
  }

  return {
    ok: true,
    distanceMeters: route.distanceMeters,
    durationSeconds,
  };
}

export function parseDurationSeconds(value: string) {
  const match = /^(\d+)(?:\.(\d+))?s$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const seconds = Number(match[1]);
  const fraction = match[2] ? Number(`0.${match[2]}`) : 0;
  if (!Number.isFinite(seconds) || !Number.isFinite(fraction)) {
    return null;
  }
  return Math.round(seconds + fraction);
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שירות חישוב ההגעה זמין רק בצד השרת.");
  }
}
