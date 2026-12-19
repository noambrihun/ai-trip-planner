import mongoose from "mongoose";
import { demoItineraryJson, demoSources, demoTrip } from "../lib/ai/itinerary-demo.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import {
  deleteItineraryById,
  readItineraryForUser,
  saveItineraryForUser,
} from "../lib/db/itineraries.ts";
import { deleteTripById, saveTrip, type NewTrip } from "../lib/db/trips.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { Itinerary } from "../lib/models/Itinerary.ts";
import { Trip } from "../lib/models/Trip.ts";
import { User } from "../lib/models/User.ts";

const itineraryIds: string[] = [];
const tripIds: string[] = [];
const userIds: string[] = [];
const password = `Itin-${crypto.randomUUID()}-pass`;

function remember(list: string[], id: string) {
  if (!list.includes(id)) {
    list.push(id);
  }
}

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@");
}

function tripPayload(): NewTrip {
  return {
    destination: demoTrip.destination,
    origin: demoTrip.origin,
    originCityCode: "TLV",
    destinationCityCode: "ATH",
    departureDate: demoTrip.departureDate,
    returnDate: demoTrip.returnDate,
    travelers: demoTrip.travelers,
    budget: demoTrip.budget,
  };
}

try {
  await connectDB();
  const userA = await createUser({
    username: "בדיקת מסלול א",
    email: `itinerary-a-${crypto.randomUUID()}@example.com`,
    password,
  });
  const userB = await createUser({
    username: "בדיקת מסלול ב",
    email: `itinerary-b-${crypto.randomUUID()}@example.com`,
    password,
  });
  if (!userA.ok || !userB.ok) {
    throw new Error("יצירת משתמשי הבדיקה נכשלה.");
  }
  userIds.push(userA.id, userB.id);

  const savedTrip = await saveTrip(tripPayload(), `user:${userA.id}`, userA.id);
  if (!savedTrip.ok) {
    throw new Error("שמירת טיול הבדיקה נכשלה.");
  }
  tripIds.push(savedTrip.id);

  const raw = demoItineraryJson();
  const invalid = await saveItineraryForUser(savedTrip.id, userA.id, "{לא תקין", demoSources);
  const [first, second] = await Promise.all([
    saveItineraryForUser(savedTrip.id, userA.id, raw, demoSources),
    saveItineraryForUser(savedTrip.id, userA.id, raw, demoSources),
  ]);
  if (first.ok) {
    remember(itineraryIds, first.id);
  }
  if (second.ok) {
    remember(itineraryIds, second.id);
  }

  const stored = await Itinerary.find({ tripId: savedTrip.id }).select("_id userId");
  for (const document of stored) {
    remember(itineraryIds, document.id);
  }

  const readOwn = await readItineraryForUser(savedTrip.id, userA.id);
  const readOther = await readItineraryForUser(savedTrip.id, userB.id);
  const saveOther = await saveItineraryForUser(savedTrip.id, userB.id, raw, demoSources);
  const repeated = await saveItineraryForUser(savedTrip.id, userA.id, raw, demoSources);
  if (repeated.ok) {
    remember(itineraryIds, repeated.id);
  }
  const afterRepeat = await Itinerary.countDocuments({ tripId: savedTrip.id });

  const report = {
    saved: first.ok && second.ok && first.id === second.id,
    readBack: readOwn.ok && readOwn.itinerary?.days.length === 2,
    invalidRejected: !invalid.ok && invalid.code === "invalid",
    otherUserBlocked:
      readOther.ok &&
      readOther.itinerary === null &&
      readOther.trip === null &&
      !saveOther.ok &&
      saveOther.code === "not_found",
    duplicateBlocked: first.ok && repeated.ok && repeated.id === first.id && afterRepeat === 1,
  };

  console.log(JSON.stringify(report));
  if (Object.values(report).some((value) => value !== true)) {
    process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({ failed: true, message: redact(error instanceof Error ? error.message : error) }));
  process.exitCode = 1;
} finally {
  try {
    const removed: boolean[] = [];
    for (const id of itineraryIds) {
      await deleteItineraryById(id);
      removed.push((await Itinerary.findById(id)) === null);
    }
    for (const id of tripIds) {
      await deleteTripById(id);
      removed.push((await Trip.findById(id)) === null);
    }
    for (const id of userIds) {
      await deleteUserById(id);
      removed.push((await User.findById(id)) === null);
    }
    if (itineraryIds.length > 0 || tripIds.length > 0 || userIds.length > 0) {
      console.log(
        JSON.stringify({
          removed: removed.every(Boolean),
          itineraries: itineraryIds.length,
          trips: tripIds.length,
          users: userIds.length,
        }),
      );
      if (!removed.every(Boolean)) {
        process.exitCode = 1;
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}
