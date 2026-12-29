import { randomUUID } from "node:crypto";
import { buildItineraryPrompt } from "@/lib/ai/itinerary-prompt";
import {
  requestItineraryModel,
  type ItineraryModelUsage,
} from "@/lib/ai/openai-responses";
import {
  chargeUnknownItineraryUsage,
  markItineraryUsageSent,
  releaseItineraryUsage,
  reserveItineraryUsage,
  settleItineraryUsage,
} from "@/lib/db/ai-usage";
import { readItineraryForUser, saveItineraryForUser } from "@/lib/db/itineraries";
import { getTripForUser } from "@/lib/db/trips";
import { enrichSavedItineraryPlaces } from "@/lib/itinerary/enrich-itinerary-places";
import type { PlacesFetch } from "@/lib/google-maps/places";
import type { MapsUsageStore } from "@/lib/google-maps/maps-usage";
import type { ItinerarySettings } from "@/lib/ai/itinerary-settings";
import {
  validateOwnedTripItineraryRequest,
  type ItineraryRequestErrors,
} from "@/lib/validators/itinerary-request";
import type { ValidatedItinerary } from "@/lib/validators/itinerary-response";
import type { ClientOptions } from "openai";

type FetchImpl = NonNullable<ClientOptions["fetch"]>;

const missingTripMessage = "הטיול לא נמצא.";
const invalidTripMessage = "לא ניתן ליצור מסלול עם פרטים לא תקינים.";
const invalidResponseMessage = "תשובת המסלול אינה תקינה.";
const saveFailedMessage = "לא הצלחנו לשמור את המסלול. נסו שוב מאוחר יותר.";
const unavailableMessage = "יצירת המסלול אינה זמינה כרגע. נסו שוב מאוחר יותר.";

export type GenerateItineraryResult =
  | {
      ok: true;
      reused: boolean;
      itinerary: ValidatedItinerary;
      trip: {
        destination: string;
        origin: string;
        departureDate: Date;
        returnDate: Date;
        travelers: number;
        budget: number;
      };
    }
  | {
      ok: false;
      code:
        | "not_found"
        | "invalid"
        | "duplicate"
        | "daily"
        | "monthly"
        | "budget"
        | "ip"
        | "settings"
        | "unavailable"
        | "timeout"
        | "limited"
        | "failed"
        | "response";
      message: string;
      fieldErrors?: ItineraryRequestErrors;
    };

export async function generateItineraryForUser(input: {
  userId: string;
  tripId: string;
  interests: readonly string[];
  ipKey: string;
  fetch?: FetchImpl;
  placesFetch?: PlacesFetch;
  mapsUsageStore?: MapsUsageStore;
  now?: Date;
  settings?: ItinerarySettings;
}): Promise<GenerateItineraryResult> {
  assertServerOnly();
  const startedAt = Date.now();

  const owned = await getTripForUser(input.tripId, input.userId);
  if (!owned.ok) {
    return { ok: false, code: "unavailable", message: unavailableMessage };
  }
  if (!owned.trip) {
    return { ok: false, code: "not_found", message: missingTripMessage };
  }

  const existing = await readSavedItinerary(input.tripId, input.userId);
  if (existing) {
    return existing;
  }

  const checked = validateOwnedTripItineraryRequest(
    {
      destination: owned.trip.destination,
      origin: owned.trip.origin,
      departureDate: owned.trip.departureDate,
      returnDate: owned.trip.returnDate,
      travelers: owned.trip.travelers,
      budget: owned.trip.budget,
    },
    input.interests,
  );
  if (!checked.ok) {
    return {
      ok: false,
      code: "invalid",
      message: checked.message || invalidTripMessage,
      fieldErrors: checked.errors,
    };
  }

  const requestId = `gen-${randomUUID()}`;
  const reserved = await reserveItineraryUsage({
    userId: input.userId,
    ipKey: input.ipKey,
    requestId,
    tripId: input.tripId,
    now: input.now,
    settings: input.settings,
  });
  if (!reserved.ok) {
    return { ok: false, code: reserved.code, message: reserved.message };
  }

  const savedAfterLock = await readSavedItinerary(input.tripId, input.userId);
  if (savedAfterLock) {
    await releaseItineraryUsage(requestId);
    return savedAfterLock;
  }

  const prompt = buildItineraryPrompt(checked.data);
  if (!prompt.ok) {
    await releaseItineraryUsage(requestId);
    return { ok: false, code: "settings", message: prompt.message };
  }

  const markedSent = await markItineraryUsageSent(requestId);
  if (!markedSent) {
    await releaseItineraryUsage(requestId);
    return { ok: false, code: "unavailable", message: unavailableMessage };
  }

  const model = await requestItineraryModel(
    { instructions: prompt.instructions, input: prompt.input },
    input.fetch ? { fetch: input.fetch } : undefined,
  );
  if (!model.ok) {
    await chargeUnknownItineraryUsage(requestId, {
      now: input.now,
      settings: input.settings,
    });
    return { ok: false, code: model.code, message: model.message };
  }

  const saved = await saveItineraryForUser(
    input.tripId,
    input.userId,
    model.outputText,
    model.sources,
  );
  await settleUsage(requestId, model.usage, input);

  if (!saved.ok) {
    if (saved.code === "invalid") {
      return { ok: false, code: "response", message: invalidResponseMessage };
    }
    return { ok: false, code: "unavailable", message: saveFailedMessage };
  }

  try {
    const savedItinerary = await readItineraryForUser(input.tripId, input.userId);
    if (savedItinerary.ok && savedItinerary.itinerary) {
      await enrichSavedItineraryPlaces({
        itineraryId: saved.id,
        userId: input.userId,
        tripId: input.tripId,
        itinerary: savedItinerary.itinerary,
        destination: owned.trip.destination,
        startedAt,
        fetch: input.placesFetch,
        usageStore: input.mapsUsageStore,
        now: input.now,
      });
    }
  } catch {
    // Enrichment must not fail a saved itinerary.
  }

  const stored = await readSavedItinerary(input.tripId, input.userId);
  if (!stored) {
    return { ok: false, code: "unavailable", message: saveFailedMessage };
  }
  return { ...stored, reused: false };
}

async function settleUsage(
  requestId: string,
  usage: ItineraryModelUsage,
  input: { now?: Date; settings?: ItinerarySettings },
) {
  await settleItineraryUsage(requestId, usage, {
    now: input.now,
    settings: input.settings,
  });
}

async function readSavedItinerary(
  tripId: string,
  userId: string,
): Promise<Extract<GenerateItineraryResult, { ok: true }> | null> {
  const result = await readItineraryForUser(tripId, userId);
  if (!result.ok || !result.trip || !result.itinerary) {
    return null;
  }

  return {
    ok: true,
    reused: true,
    itinerary: result.itinerary,
    trip: {
      destination: result.trip.destination,
      origin: result.trip.origin,
      departureDate: result.trip.departureDate,
      returnDate: result.trip.returnDate,
      travelers: result.trip.travelers,
      budget: result.trip.budget,
    },
  };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("יצירת המסלול זמינה רק בצד השרת.");
  }
}
