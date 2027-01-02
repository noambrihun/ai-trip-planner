import { consumeMapsUsage, type MapsUsageStore } from "@/lib/google-maps/maps-usage";
import { matchPlaceCandidates } from "@/lib/google-maps/place-matcher";
import { readMapsSettings, type MapsSettings } from "@/lib/google-maps/maps-settings";
import { searchPlacesText, type PlacesFetch } from "@/lib/google-maps/places";
import type { PlaceMatchStatus, PlaceSearchContext } from "@/lib/google-maps/place-types";
import { savePlaceMatches, type StoredPlaceMatch } from "@/lib/db/place-matches";
import {
  activitySearchContext,
  buildActivityPlaceQuery,
  searchLanguageForActivity,
} from "@/lib/itinerary/place-query";
import type { ValidatedItinerary } from "@/lib/validators/itinerary-response";

const parts = ["morning", "afternoon", "evening"] as const;

export async function enrichSavedItineraryPlaces(input: {
  itineraryId: string;
  userId: string;
  tripId: string;
  itinerary: ValidatedItinerary;
  destination: string;
  startedAt: number;
  fetch?: PlacesFetch;
  usageStore?: MapsUsageStore;
  settings?: MapsSettings;
  now?: Date;
  onlyUnverified?: boolean;
  existingMatches?: readonly StoredPlaceMatch[];
  allowedDates?: readonly string[];
}) {
  const loaded = input.settings ? { ok: true as const, settings: input.settings } : readMapsSettings();
  if (!loaded.ok || !loaded.settings.enabled) {
    return;
  }

  const remaining =
    loaded.settings.generationBudgetMs - (Date.now() - input.startedAt) - loaded.settings.safetyMarginMs;
  if (remaining < loaded.settings.requestTimeoutMs) {
    return;
  }

  const deadline = Date.now() + Math.min(loaded.settings.enrichmentTimeoutMs, remaining);
  const context: PlaceSearchContext = {
    destination: input.destination,
    countryCode: null,
  };
  const matches: StoredPlaceMatch[] = [];
  const cache = new Map<string, Promise<StoredPlaceMatch>>();
  const verifiedKeys = new Set(
    (input.existingMatches ?? [])
      .filter((match) => match.matchStatus === "verified" && Boolean(match.placeId))
      .map((match) => `${match.date}:${match.part}:${match.index}`),
  );
  const allowedDates = input.allowedDates ? new Set(input.allowedDates) : null;
  const jobs = listJobs(input.itinerary).filter((job) => {
    if (allowedDates && !allowedDates.has(job.date)) {
      return false;
    }
    if (!input.onlyUnverified) {
      return true;
    }
    return !verifiedKeys.has(`${job.date}:${job.part}:${job.index}`);
  });

  await runPool(jobs, loaded.settings.maxConcurrent, async (job) => {
    if (Date.now() >= deadline) {
      matches.push(statusMatch(job, "unavailable"));
      return;
    }

    const query = buildActivityPlaceQuery(job.activity, context);
    if (!query.searchable || !query.query) {
      matches.push(statusMatch(job, "skipped"));
      return;
    }

    const activityContext = activitySearchContext(job.activity, context);
    const cacheKey = `${query.query}|${searchLanguageForActivity(job.activity)}`;
    const pending =
      cache.get(cacheKey) ??
      lookupPlace(
        query.query,
        query,
        activityContext,
        searchLanguageForActivity(job.activity),
        input,
        loaded.settings,
        deadline,
      );
    cache.set(cacheKey, pending);
    const stored = await pending;
    matches.push({ ...stored, date: job.date, part: job.part, index: job.index });
  });

  if (matches.length > 0) {
    await savePlaceMatches(input.itineraryId, input.userId, input.tripId, matches);
  }
}

async function lookupPlace(
  queryText: string,
  query: ReturnType<typeof buildActivityPlaceQuery>,
  context: PlaceSearchContext,
  languageCode: "he" | "en",
  input: {
    userId: string;
    itineraryId: string;
    fetch?: PlacesFetch;
    usageStore?: MapsUsageStore;
    now?: Date;
  },
  settings: MapsSettings,
  deadline: number,
): Promise<StoredPlaceMatch> {
  const result = await searchWithRetry({
    query: queryText,
    userId: input.userId,
    itineraryId: input.itineraryId,
    fetch: input.fetch,
    usageStore: input.usageStore,
    settings,
    now: input.now,
    timeoutMs: Math.min(settings.requestTimeoutMs, Math.max(1, deadline - Date.now())),
    regionCode: context.countryCode,
    languageCode,
  });

  const decision = result.ok
    ? matchPlaceCandidates(query, result.places, context)
    : { status: "unavailable" as const, place: null };

  return {
    date: "",
    part: "morning",
    index: 0,
    placeId: decision.status === "verified" ? decision.place?.id ?? null : null,
    matchStatus: decision.status,
  };
}

async function searchWithRetry(input: {
  query: string;
  userId: string;
  itineraryId: string;
  fetch?: PlacesFetch;
  usageStore?: MapsUsageStore;
  settings: MapsSettings;
  now?: Date;
  timeoutMs: number;
  regionCode?: string | null;
  languageCode?: "he" | "en";
}) {
  const first = await consumeAndSearch(input);
  if (first.ok || !first.retryable) {
    return first;
  }
  return consumeAndSearch(input);
}

async function consumeAndSearch(input: {
  query: string;
  userId: string;
  itineraryId: string;
  fetch?: PlacesFetch;
  usageStore?: MapsUsageStore;
  settings: MapsSettings;
  now?: Date;
  timeoutMs: number;
  regionCode?: string | null;
  languageCode?: "he" | "en";
}) {
  const usage = await consumeMapsUsage(
    {
      sku: "textSearch",
      userId: input.userId,
      itineraryId: input.itineraryId,
      now: input.now,
      settings: input.settings,
    },
    input.usageStore,
  );
  if (usage !== "allowed") {
    return { ok: false as const, retryable: false, places: [] };
  }

  return searchPlacesText(input.query, {
    fetch: input.fetch,
    timeoutMs: input.timeoutMs,
    regionCode: input.regionCode,
    languageCode: input.languageCode,
  });
}

function listJobs(itinerary: ValidatedItinerary) {
  return itinerary.days.flatMap((day) =>
    parts.flatMap((part) =>
      day[part].map((activity, index) => ({
        date: day.date,
        part,
        index,
        activity,
      })),
    ),
  );
}

function statusMatch(
  job: { date: string; part: "morning" | "afternoon" | "evening"; index: number },
  matchStatus: PlaceMatchStatus,
): StoredPlaceMatch {
  return {
    date: job.date,
    part: job.part,
    index: job.index,
    placeId: null,
    matchStatus,
  };
}

async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const current = next;
      next += 1;
      const item = items[current];
      if (item !== undefined) {
        await worker(item);
      }
    }
  });
  await Promise.all(runners);
}
