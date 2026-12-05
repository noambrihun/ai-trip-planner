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

export async function saveTrip(trip: NewTrip): Promise<SaveTripResult> {
  assertServerOnly();
  if (!isCityCode(trip.originCityCode) || !isCityCode(trip.destinationCityCode)) {
    return { ok: false, code: "invalid" };
  }

  try {
    await connectDB();
    const created = await Trip.create({
      destination: trip.destination,
      origin: trip.origin,
      originCityCode: trip.originCityCode,
      destinationCityCode: trip.destinationCityCode,
      departureDate: trip.departureDate,
      returnDate: trip.returnDate,
      travelers: trip.travelers,
      budget: trip.budget,
    });
    return { ok: true, id: created.id };
  } catch {
    return { ok: false, code: "database" };
  }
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
