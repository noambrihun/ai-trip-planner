import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import { getTripForUser } from "@/lib/db/trips";
import { Itinerary } from "@/lib/models/Itinerary";
import type { ItinerarySource } from "@/lib/ai/openai-responses";
import type { ItineraryRequest } from "@/lib/validators/itinerary-request";
import {
  validateItineraryResponse,
  type ValidatedItinerary,
} from "@/lib/validators/itinerary-response";
import { attachPlaceMatches, readPlaceMatchesForUser } from "@/lib/db/place-matches";

export type SaveItineraryResult =
  | { ok: true; id: string }
  | { ok: false; code: "invalid" | "not_found" | "database" };

export type ReadItineraryResult =
  | { ok: true; itinerary: ValidatedItinerary | null; trip: ItineraryRequest | null }
  | { ok: false; code: "database" };

export type ReadOwnedItineraryRecordResult =
  | {
      ok: true;
      itineraryId: string | null;
      itinerary: ValidatedItinerary | null;
      trip: ItineraryRequest | null;
    }
  | { ok: false; code: "database" };

const objectIdPattern = /^[a-fA-F0-9]{24}$/;
let itineraryIndexesReady: Promise<void> | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שמירת המסלול זמינה רק בצד השרת.");
  }
}

export async function saveItineraryForUser(
  tripId: string,
  userId: string,
  rawJson: string,
  sources: readonly ItinerarySource[],
): Promise<SaveItineraryResult> {
  assertServerOnly();
  const owned = await readOwnedTrip(tripId, userId);
  if (!owned.ok) {
    return owned;
  }

  const checked = validateItineraryResponse(rawJson, owned.trip, sources);
  if (!checked.ok) {
    return { ok: false, code: "invalid" };
  }

  try {
    await connectDB();
    await ensureItineraryIndexes();
    const created = await Itinerary.create({
      userId: owned.userObjectId,
      tripId: owned.tripObjectId,
      rawJson,
      sources: sources.map((source) => ({
        url: source.url.trim(),
        title: source.title,
      })),
    });
    return { ok: true, id: created.id };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      return { ok: false, code: "database" };
    }

    try {
      const existing = await Itinerary.findOne({
        tripId: owned.tripObjectId,
        userId: owned.userObjectId,
      });
      if (!existing) {
        return { ok: false, code: "database" };
      }
      return { ok: true, id: existing.id };
    } catch {
      return { ok: false, code: "database" };
    }
  }
}

export async function readItineraryForUser(
  tripId: string,
  userId: string,
): Promise<ReadItineraryResult> {
  assertServerOnly();
  const owned = await readOwnedTrip(tripId, userId);
  if (!owned.ok) {
    if (owned.code === "database") {
      return { ok: false, code: "database" };
    }
    return { ok: true, itinerary: null, trip: null };
  }

  try {
    await connectDB();
    const document = await Itinerary.findOne({
      tripId: owned.tripObjectId,
      userId: owned.userObjectId,
    });
    if (!document) {
      return { ok: true, itinerary: null, trip: owned.trip };
    }

    const checked = validateItineraryResponse(document.rawJson, owned.trip, document.sources);
    if (!checked.ok) {
      return { ok: true, itinerary: null, trip: owned.trip };
    }

    const matches = await readPlaceMatchesForUser(tripId, userId);
    return {
      ok: true,
      itinerary: attachPlaceMatches(checked.itinerary, matches),
      trip: owned.trip,
    };
  } catch {
    return { ok: false, code: "database" };
  }
}

export async function readOwnedItineraryRecord(
  tripId: string,
  userId: string,
): Promise<ReadOwnedItineraryRecordResult> {
  assertServerOnly();
  const owned = await readOwnedTrip(tripId, userId);
  if (!owned.ok) {
    if (owned.code === "database") {
      return { ok: false, code: "database" };
    }
    return { ok: true, itineraryId: null, itinerary: null, trip: null };
  }

  try {
    await connectDB();
    const document = await Itinerary.findOne({
      tripId: owned.tripObjectId,
      userId: owned.userObjectId,
    });
    if (!document) {
      return { ok: true, itineraryId: null, itinerary: null, trip: owned.trip };
    }

    const checked = validateItineraryResponse(document.rawJson, owned.trip, document.sources);
    if (!checked.ok) {
      return { ok: true, itineraryId: document.id, itinerary: null, trip: owned.trip };
    }

    const matches = await readPlaceMatchesForUser(tripId, userId);
    return {
      ok: true,
      itineraryId: document.id,
      itinerary: attachPlaceMatches(checked.itinerary, matches),
      trip: owned.trip,
    };
  } catch {
    return { ok: false, code: "database" };
  }
}

export async function listSavedItineraryTripIds(userId: string): Promise<string[] | null> {
  assertServerOnly();
  if (!objectIdPattern.test(userId)) {
    return null;
  }

  try {
    await connectDB();
    const documents = await Itinerary.find({ userId }).select("tripId");
    return documents.map((document) => document.tripId.toHexString());
  } catch {
    return null;
  }
}

export async function deleteItineraryById(id: string) {
  assertServerOnly();
  if (!objectIdPattern.test(id)) {
    return;
  }

  await connectDB();
  await Itinerary.deleteOne({ _id: id });
}

async function readOwnedTrip(tripId: string, userId: string) {
  if (!objectIdPattern.test(tripId) || !objectIdPattern.test(userId)) {
    return { ok: false as const, code: "not_found" as const };
  }

  const result = await getTripForUser(tripId, userId);
  if (!result.ok) {
    return { ok: false as const, code: "database" as const };
  }
  if (!result.trip) {
    return { ok: false as const, code: "not_found" as const };
  }

  return {
    ok: true as const,
    trip: toItineraryRequest(result.trip),
    userObjectId: new mongoose.Types.ObjectId(userId),
    tripObjectId: new mongoose.Types.ObjectId(tripId),
  };
}

function toItineraryRequest(trip: {
  destination: string;
  origin: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
}): ItineraryRequest {
  return {
    destination: trip.destination,
    origin: trip.origin,
    departureDate: trip.departureDate,
    returnDate: trip.returnDate,
    travelers: trip.travelers,
    budget: trip.budget,
    interests: [],
    days: inclusiveDays(trip.departureDate, trip.returnDate),
  };
}

function inclusiveDays(departure: Date, returnDate: Date) {
  const start = Date.UTC(departure.getFullYear(), departure.getMonth(), departure.getDate());
  const end = Date.UTC(returnDate.getFullYear(), returnDate.getMonth(), returnDate.getDate());
  return Math.round((end - start) / 86_400_000) + 1;
}

function ensureItineraryIndexes() {
  itineraryIndexesReady ??= Itinerary.createIndexes().then(() => undefined);
  return itineraryIndexesReady;
}

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}
