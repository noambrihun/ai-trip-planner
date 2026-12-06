import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import { Trip, type TripData } from "@/lib/models/Trip";
import type { ValidTripForm } from "@/lib/validators/trip-form";

const cityCodePattern = /^[A-Za-z]{3}$/;

export type NewTrip = ValidTripForm & {
  originCityCode: string;
  destinationCityCode: string;
};

export type StoredTrip = TripData & {
  id: string;
};

export type SaveTripResult =
  | { ok: true; id: string }
  | { ok: false; code: "invalid" | "database" };

export type GetTripResult =
  | { ok: true; trip: StoredTrip | null }
  | { ok: false; code: "database" };

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("פעולות הטיול זמינות רק בצד השרת.");
  }
}

function isCityCode(value: string) {
  return cityCodePattern.test(value);
}

let tripIndexesReady: Promise<void> | null = null;

export async function saveTrip(trip: NewTrip, ownerKey: string): Promise<SaveTripResult> {
  assertServerOnly();
  if (!isCityCode(trip.originCityCode) || !isCityCode(trip.destinationCityCode)) {
    return { ok: false, code: "invalid" };
  }
  if (ownerKey.trim().length < 8) {
    return { ok: false, code: "invalid" };
  }

  const dedupeKey = buildDedupeKey(trip, ownerKey.trim());

  try {
    await connectDB();
    await ensureTripIndexes();
    const created = await Trip.create({
      destination: trip.destination,
      origin: trip.origin,
      originCityCode: trip.originCityCode,
      destinationCityCode: trip.destinationCityCode,
      departureDate: trip.departureDate,
      returnDate: trip.returnDate,
      travelers: trip.travelers,
      budget: trip.budget,
      dedupeKey,
    });
    return { ok: true, id: created.id };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      return { ok: false, code: "database" };
    }

    try {
      const existing = await Trip.findOne({ dedupeKey });
      if (!existing) {
        return { ok: false, code: "database" };
      }
      return { ok: true, id: existing.id };
    } catch {
      return { ok: false, code: "database" };
    }
  }
}

function ensureTripIndexes() {
  tripIndexesReady ??= Trip.createIndexes().then(() => undefined);
  return tripIndexesReady;
}

function buildDedupeKey(trip: NewTrip, ownerKey: string) {
  const material = [
    normalizeText(trip.origin),
    normalizeText(trip.destination),
    trip.originCityCode.toUpperCase(),
    trip.destinationCityCode.toUpperCase(),
    dateKey(trip.departureDate),
    dateKey(trip.returnDate),
    String(trip.travelers),
    String(trip.budget),
    ownerKey,
  ].join("\n");
  return createHash("sha256").update(material).digest("hex");
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isDuplicateKeyError(error: unknown) {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3 || seen.has(value)) {
      return;
    }
    seen.add(value);
    const record = value as { cause?: unknown };
    visit(record.cause, depth + 1);
  };
  visit(error, 0);
  for (const value of seen) {
    if (typeof value === "object" && value !== null && "code" in value) {
      if ((value as { code?: unknown }).code === 11000) {
        return true;
      }
    }
  }
  return false;
}

export async function getTripById(id: string): Promise<GetTripResult> {
  assertServerOnly();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return { ok: true, trip: null };
  }

  try {
    await connectDB();
    const document = await Trip.findById(id);
    if (!document) {
      return { ok: true, trip: null };
    }

    return {
      ok: true,
      trip: {
        id: document.id,
        destination: document.destination,
        origin: document.origin,
        originCityCode: document.originCityCode,
        destinationCityCode: document.destinationCityCode,
        departureDate: document.departureDate,
        returnDate: document.returnDate,
        travelers: document.travelers,
        budget: document.budget,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      },
    };
  } catch {
    return { ok: false, code: "database" };
  }
}

export async function deleteTripById(id: string) {
  assertServerOnly();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return false;
  }

  try {
    await connectDB();
    const deleted = await Trip.findByIdAndDelete(id);
    return deleted !== null;
  } catch {
    return false;
  }
}
