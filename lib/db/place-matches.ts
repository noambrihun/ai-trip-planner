import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import type { PlaceMatchStatus } from "@/lib/google-maps/place-types";
import { PlaceMatch } from "@/lib/models/PlaceMatch";
import type { ItineraryPlace } from "@/lib/itinerary/normalize-itinerary";
import type { ValidatedItinerary } from "@/lib/validators/itinerary-response";

export type StoredPlaceMatch = {
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
  placeId: string | null;
  matchStatus: PlaceMatchStatus;
};

export async function savePlaceMatches(
  itineraryId: string,
  userId: string,
  tripId: string,
  matches: readonly StoredPlaceMatch[],
) {
  assertServerOnly();
  if (!isObjectId(itineraryId) || !isObjectId(userId) || !isObjectId(tripId)) {
    return false;
  }

  try {
    await connectDB();
    await PlaceMatch.createIndexes();
    for (const match of matches) {
      await PlaceMatch.updateOne(
        {
          itineraryId: new mongoose.Types.ObjectId(itineraryId),
          date: match.date,
          part: match.part,
          index: match.index,
        },
        {
          $set: {
            userId: new mongoose.Types.ObjectId(userId),
            tripId: new mongoose.Types.ObjectId(tripId),
            placeId: match.placeId,
            matchStatus: match.matchStatus,
          },
        },
        { upsert: true },
      );
    }
    return true;
  } catch {
    return false;
  }
}

export async function readPlaceMatchesForUser(tripId: string, userId: string) {
  assertServerOnly();
  if (!isObjectId(tripId) || !isObjectId(userId)) {
    return [];
  }

  try {
    await connectDB();
    const documents = await PlaceMatch.find({
      tripId: new mongoose.Types.ObjectId(tripId),
      userId: new mongoose.Types.ObjectId(userId),
    });
    return documents.map((document) => ({
      date: document.date,
      part: document.part,
      index: document.index,
      placeId: document.placeId,
      matchStatus: document.matchStatus,
    }));
  } catch {
    return [];
  }
}

export async function readOwnedPlaceMatch(input: {
  tripId: string;
  userId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
}) {
  assertServerOnly();
  if (!isObjectId(input.tripId) || !isObjectId(input.userId)) {
    return null;
  }

  try {
    await connectDB();
    const document = await PlaceMatch.findOne({
      tripId: new mongoose.Types.ObjectId(input.tripId),
      userId: new mongoose.Types.ObjectId(input.userId),
      date: input.date,
      part: input.part,
      index: input.index,
    });
    if (!document) {
      return null;
    }
    return {
      itineraryId: document.itineraryId.toHexString(),
      placeId: document.placeId,
      matchStatus: document.matchStatus,
    };
  } catch {
    return null;
  }
}

export function attachPlaceMatches(
  itinerary: ValidatedItinerary,
  matches: readonly StoredPlaceMatch[],
): ValidatedItinerary {
  const byKey = new Map(
    matches.map((match) => [`${match.date}:${match.part}:${match.index}`, match]),
  );

  return {
    ...itinerary,
    days: itinerary.days.map((day) => ({
      ...day,
      morning: attachPart(day.date, "morning", day.morning, byKey),
      afternoon: attachPart(day.date, "afternoon", day.afternoon, byKey),
      evening: attachPart(day.date, "evening", day.evening, byKey),
    })),
  };
}

function attachPart(
  date: string,
  part: StoredPlaceMatch["part"],
  activities: ValidatedItinerary["days"][number]["morning"],
  matches: Map<string, StoredPlaceMatch>,
) {
  return activities.map((activity, index) => {
    const match = matches.get(`${date}:${part}:${index}`);
    if (!match) {
      return activity;
    }
    return {
      ...activity,
      place: withMatch(activity.place, match),
    };
  });
}

function withMatch(place: ItineraryPlace, match: StoredPlaceMatch): ItineraryPlace {
  return {
    ...place,
    placeId: match.matchStatus === "verified" ? match.placeId : null,
    matchStatus: match.matchStatus,
    address: null,
    latitude: null,
    longitude: null,
  };
}

function isObjectId(value: string) {
  return /^[a-fA-F0-9]{24}$/.test(value);
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שמירת התאמות המקומות זמינה רק בצד השרת.");
  }
}
