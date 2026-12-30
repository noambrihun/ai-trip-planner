import { readItineraryForUser } from "@/lib/db/itineraries";
import { getTripForUser } from "@/lib/db/trips";
import type { MapsFetch } from "@/lib/google-maps/maps-http";
import { fetchPlaceLocation } from "@/lib/google-maps/place-location";
import { computeRoute } from "@/lib/google-maps/routes";
import { readRoutesSettings, type RoutesSettings } from "@/lib/google-maps/routes-settings";
import {
  acquireRoutesLock,
  consumeRoutesRateLimit,
  consumeRoutesSku,
  releaseRoutesLock,
  type RoutesUsageStore,
} from "@/lib/google-maps/routes-usage";
import { fetchTimeZoneId } from "@/lib/google-maps/timezone";
import {
  routeErrorMessages,
  routeTravelModes,
  type RouteErrorCode,
  type RouteLegRef,
  type RouteTravelMode,
} from "@/lib/google-maps/route-types";
import { findConsecutiveVerifiedPair } from "@/lib/itinerary/route-legs";
import type { ItineraryActivity } from "@/lib/validators/itinerary-response";
import {
  isWithinTransitWindow,
  localDateTimeToUtcIso,
  resolveLocalDeparture,
} from "@/lib/itinerary/transit-departure";

export type ComputeOwnedRouteResult =
  | {
      ok: true;
      distanceMeters: number;
      durationSeconds: number;
      travelMode: RouteTravelMode;
    }
  | { ok: false; code: RouteErrorCode; message: string };

export async function computeOwnedRoute(input: {
  userId: string | null;
  tripId: string;
  date: string;
  part: RouteLegRef["part"];
  index: number;
  travelMode: string;
  ipKey: string;
  fetch?: MapsFetch;
  usageStore?: RoutesUsageStore;
  now?: Date;
  settings?: RoutesSettings;
  readTrip?: typeof getTripForUser;
  readItinerary?: typeof readItineraryForUser;
}): Promise<ComputeOwnedRouteResult> {
  if (!input.userId) {
    return fail("unauthorized");
  }
  if (!isTravelMode(input.travelMode) || !isPart(input.part) || !Number.isInteger(input.index) || input.index < 0) {
    return fail("invalid");
  }

  const settings = input.settings ? { ok: true as const, settings: input.settings } : readRoutesSettings();
  if (!settings.ok || !settings.settings.enabled) {
    return fail("unavailable");
  }

  const trip = await (input.readTrip ?? getTripForUser)(input.tripId, input.userId);
  if (!trip.ok) {
    return fail("unavailable");
  }
  if (!trip.trip) {
    return fail("not_found");
  }

  const itinerary = await (input.readItinerary ?? readItineraryForUser)(input.tripId, input.userId);
  if (!itinerary.ok) {
    return fail("unavailable");
  }
  if (!itinerary.itinerary) {
    return fail("not_found");
  }

  const pair = findConsecutiveVerifiedPair(itinerary.itinerary, {
    date: input.date,
    part: input.part,
    index: input.index,
  });
  if (!pair.ok) {
    return fail(pair.code);
  }

  const originPlaceId = pair.origin.activity.place.placeId;
  const destinationPlaceId = pair.destination.activity.place.placeId;
  if (!originPlaceId || !destinationPlaceId) {
    return fail("not_verified");
  }

  const now = input.now ?? new Date();
  const rate = await consumeRoutesRateLimit(
    {
      userId: input.userId,
      tripId: input.tripId,
      ipKey: input.ipKey,
      now,
      settings: settings.settings,
    },
    input.usageStore,
  );
  if (rate !== "allowed") {
    return fail(rate === "rate_limited" ? "rate_limited" : "unavailable");
  }

  const lockKey = [
    input.userId,
    input.tripId,
    input.date,
    input.part,
    String(input.index),
    input.travelMode,
  ].join(":");
  const locked = await acquireRoutesLock(lockKey, {
    now,
    ttlMs: settings.settings.inflightTtlMs,
    store: input.usageStore,
  });
  if (!locked.ok) {
    return fail(locked.decision === "duplicate" ? "duplicate" : "unavailable");
  }

  try {
    let departureTime: string | undefined;
    if (input.travelMode === "TRANSIT") {
      const departure = await resolveTransitDeparture({
        date: input.date,
        activity: pair.origin.activity,
        originPlaceId,
        userId: input.userId,
        tripId: input.tripId,
        ipKey: input.ipKey,
        now,
        settings: settings.settings,
        fetch: input.fetch,
        usageStore: input.usageStore,
      });
      if (!departure.ok) {
        return fail(departure.code);
      }
      departureTime = departure.departureTime;
    }

    const routed = await callWithRetry({
      sku: "computeRoutes",
      userId: input.userId,
      tripId: input.tripId,
      ipKey: input.ipKey,
      now,
      settings: settings.settings,
      usageStore: input.usageStore,
      run: () =>
        computeRoute(
          {
            originPlaceId,
            destinationPlaceId,
            travelMode: input.travelMode as RouteTravelMode,
            departureTime,
          },
          { fetch: input.fetch, timeoutMs: settings.settings.requestTimeoutMs },
        ),
    });

    if (!routed.ok) {
      if (routed.code === "limited") {
        return fail("limited");
      }
      if (routed.result && !routed.result.ok) {
        return fail(routed.result.code);
      }
      return fail("unavailable");
    }

    return {
      ok: true,
      distanceMeters: routed.result.distanceMeters,
      durationSeconds: routed.result.durationSeconds,
      travelMode: input.travelMode,
    };
  } finally {
    await releaseRoutesLock(lockKey, locked.ownerId, input.usageStore);
  }
}

async function resolveTransitDeparture(input: {
  date: string;
  activity: ItineraryActivity;
  originPlaceId: string;
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
  fetch?: MapsFetch;
  usageStore?: RoutesUsageStore;
}): Promise<{ ok: true; departureTime: string } | { ok: false; code: RouteErrorCode }> {
  const local = resolveLocalDeparture(input.date, input.activity);
  if (!local.ok) {
    return local;
  }

  const location = await callWithRetry({
    sku: "placeDetails",
    userId: input.userId,
    tripId: input.tripId,
    ipKey: input.ipKey,
    now: input.now,
    settings: input.settings,
    usageStore: input.usageStore,
    run: () => fetchPlaceLocation(input.originPlaceId, { fetch: input.fetch, timeoutMs: input.settings.requestTimeoutMs }),
  });
  if (!location.ok) {
    return { ok: false, code: location.code === "limited" ? "limited" : "timezone_unavailable" };
  }

  const approxTimestamp = Math.floor(Date.parse(`${local.date}T${local.time}:00Z`) / 1000);
  const zone = await callWithRetry({
    sku: "timeZone",
    userId: input.userId,
    tripId: input.tripId,
    ipKey: input.ipKey,
    now: input.now,
    settings: input.settings,
    usageStore: input.usageStore,
    run: () =>
      fetchTimeZoneId(
        {
          latitude: location.result.latitude,
          longitude: location.result.longitude,
          timestampSeconds: Number.isFinite(approxTimestamp) ? approxTimestamp : Math.floor(input.now.getTime() / 1000),
        },
        { fetch: input.fetch, timeoutMs: input.settings.requestTimeoutMs },
      ),
  });
  if (!zone.ok) {
    return { ok: false, code: zone.code === "limited" ? "limited" : "timezone_unavailable" };
  }

  const departureTime = localDateTimeToUtcIso(local.date, local.time, zone.result.timeZoneId);
  if (!departureTime) {
    return { ok: false, code: "timezone_unavailable" };
  }
  if (!isWithinTransitWindow(departureTime, input.now)) {
    return { ok: false, code: "transit_window" };
  }

  return { ok: true, departureTime };
}

async function callWithRetry<T extends { ok: true } | { ok: false; retryable: boolean; timedOut?: boolean }>(input: {
  sku: "computeRoutes" | "placeDetails" | "timeZone";
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
  usageStore?: RoutesUsageStore;
  run: () => Promise<T>;
}): Promise<{ ok: true; result: Extract<T, { ok: true }> } | { ok: false; code: "limited" | "unavailable"; result?: T }> {
  const attempts = input.settings.maxRetries + 1;
  let last: T | undefined;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const usage = await consumeRoutesSku(
      {
        sku: input.sku,
        userId: input.userId,
        tripId: input.tripId,
        ipKey: input.ipKey,
        now: input.now,
        settings: input.settings,
      },
      input.usageStore,
    );
    if (usage === "limited") {
      return { ok: false, code: "limited" };
    }
    if (usage !== "allowed") {
      return { ok: false, code: "unavailable" };
    }

    let result: T;
    try {
      result = await input.run();
    } catch {
      result = { ok: false, retryable: true } as T;
    }

    last = result;
    if (result.ok) {
      return { ok: true, result: result as Extract<T, { ok: true }> };
    }
    if (!result.retryable) {
      return { ok: false, code: "unavailable", result };
    }
  }

  return { ok: false, code: "unavailable", result: last };
}

function fail(code: RouteErrorCode): ComputeOwnedRouteResult {
  return { ok: false, code, message: routeErrorMessages[code] };
}

function isTravelMode(value: string): value is RouteTravelMode {
  return (routeTravelModes as readonly string[]).includes(value);
}

function isPart(value: string): value is RouteLegRef["part"] {
  return value === "morning" || value === "afternoon" || value === "evening";
}
