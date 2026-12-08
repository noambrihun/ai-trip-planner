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

export type TripCard = {
  id: string;
  destination: string;
  origin: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
};

export type SaveTripResult =
  | { ok: true; id: string }
  | { ok: false; code: "invalid" | "database" };

export type GetTripResult =
  | { ok: true; trip: StoredTrip | null }
  | { ok: false; code: "database" };

export type ListTripsResult =
  | { ok: true; trips: TripCard[] }
  | { ok: false; code: "invalid" | "database" };

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("פעולות הטיול זמינות רק בצד השרת.");
  }
}

function isCityCode(value: string) {
  return cityCodePattern.test(value);
}

let tripIndexesReady: Promise<void> | null = null;

export async function saveTrip(
  trip: NewTrip,
  ownerKey: string,
  userId?: string | null,
): Promise<SaveTripResult> {
  assertServerOnly();
  if (!isCityCode(trip.originCityCode) || !isCityCode(trip.destinationCityCode)) {
    return { ok: false, code: "invalid" };
  }

  const owner = parseUserId(userId);
  if (!owner.ok) {
    return { ok: false, code: "invalid" };
  }
  const dedupeOwner = owner.value ? `user:${owner.value.toHexString()}` : ownerKey.trim();
  if (dedupeOwner.length < 8) {
    return { ok: false, code: "invalid" };
  }

  const dedupeKey = buildDedupeKey(trip, dedupeOwner);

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
      ...(owner.value ? { userId: owner.value } : {}),
    });
    return { ok: true, id: created.id };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      return { ok: false, code: "database" };
    }

    try {
      const existing = await Trip.findOne({ dedupeKey });
      if (!existing || !sameOwner(existing.userId, owner.value)) {
        return { ok: false, code: "database" };
      }
      return { ok: true, id: existing.id };
    } catch {
      return { ok: false, code: "database" };
    }
  }
}

export async function listTripsByUserId(userId: string): Promise<ListTripsResult> {
  assertServerOnly();
  const owner = parseUserId(userId);
  if (!owner.ok || !owner.value) {
    return { ok: false, code: "invalid" };
  }

  try {
    await connectDB();
    const documents = await Trip.find({ userId: owner.value }).sort({ createdAt: -1, _id: -1 });
    return {
      ok: true,
      trips: documents.map((document) => ({
        id: document.id,
        destination: document.destination,
        origin: document.origin,
        departureDate: document.departureDate,
        returnDate: document.returnDate,
        travelers: document.travelers,
        budget: document.budget,
      })),
    };
  } catch {
    return { ok: false, code: "database" };
  }
}

export async function getTripForUser(id: string, userId: string): Promise<GetTripResult> {
  assertServerOnly();
  const owner = parseUserId(userId);
  if (!owner.ok || !owner.value || !mongoose.Types.ObjectId.isValid(id) || !isObjectIdHex(id)) {
    return { ok: true, trip: null };
  }

  try {
    await connectDB();
    const document = await Trip.findOne({ _id: id, userId: owner.value });
    if (!document) {
      return { ok: true, trip: null };
    }
    return { ok: true, trip: toStoredTrip(document) };
  } catch {
    return { ok: false, code: "database" };
  }
}

function ensureTripIndexes() {
  tripIndexesReady ??= Trip.createIndexes().then(() => undefined);
  return tripIndexesReady;
}

const objectIdPattern = /^[a-fA-F0-9]{24}$/;

function isObjectIdHex(value: string) {
  return objectIdPattern.test(value);
}

function parseUserId(userId: string | null | undefined) {
  if (userId == null || userId.trim() === "") {
    return { ok: true as const, value: null };
  }
  const trimmed = userId.trim();
  if (!isObjectIdHex(trimmed)) {
    return { ok: false as const };
  }
  return { ok: true as const, value: new mongoose.Types.ObjectId(trimmed) };
}

function sameOwner(
  stored: mongoose.Types.ObjectId | undefined,
  expected: mongoose.Types.ObjectId | null,
) {
  const storedId = stored ? stored.toHexString() : null;
  const expectedId = expected ? expected.toHexString() : null;
  return storedId === expectedId;
}

function toStoredTrip(document: {
  id: string;
  destination: string;
  origin: string;
  originCityCode: string;
  destinationCityCode: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
  createdAt: Date;
  updatedAt: Date;
}): StoredTrip {
  return {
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
  };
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

    return { ok: true, trip: toStoredTrip(document) };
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
