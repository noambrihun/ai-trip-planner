import type { MapDayPlaces } from "@/lib/itinerary/map-places";

export type MapDayCache = {
  days: Map<string, MapDayPlaces>;
  inflight: Map<string, Promise<MapDayPlaces | null>>;
};

let sessionCache: MapDayCache | null = null;
let sessionUsers = 0;
let mapLoadCounted = false;

export function createMapDayCache(): MapDayCache {
  return {
    days: new Map(),
    inflight: new Map(),
  };
}

export function retainMapDaySession() {
  sessionUsers += 1;
  sessionCache ??= createMapDayCache();
  return sessionCache;
}

export function readMapDaySession() {
  return sessionCache;
}

export function releaseMapDaySession() {
  sessionUsers = Math.max(0, sessionUsers - 1);
  queueMicrotask(() => {
    if (sessionUsers === 0) {
      sessionCache = null;
      mapLoadCounted = false;
    }
  });
}

export function readMapLoadCounted() {
  return mapLoadCounted;
}

export function markMapLoadCounted() {
  mapLoadCounted = true;
}

export function openMapDaySession() {
  return retainMapDaySession();
}

export function closeMapDaySession() {
  releaseMapDaySession();
}

export function readCachedMapDay(cache: MapDayCache, date: string) {
  return cache.days.get(date) ?? null;
}

export async function loadMapDayOnce(
  cache: MapDayCache,
  date: string,
  loader: () => Promise<MapDayPlaces | null>,
) {
  const cached = cache.days.get(date);
  if (cached) {
    return cached;
  }

  const pending = cache.inflight.get(date);
  if (pending) {
    return pending;
  }

  const request = loader()
    .then((day) => {
      if (day) {
        cache.days.set(date, day);
      }
      return day;
    })
    .finally(() => {
      cache.inflight.delete(date);
    });

  cache.inflight.set(date, request);
  return request;
}

export function ensureSingleMap<T>(existing: T | null, create: () => T) {
  return existing ?? create();
}
