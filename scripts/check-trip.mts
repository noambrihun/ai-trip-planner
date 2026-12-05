import mongoose from "mongoose";
import { saveTripDetails, type SaveTripState } from "../app/actions/save-trip.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { deleteTripById, getTripById, saveTrip, type NewTrip } from "../lib/db/trips.ts";
import { searchCityCodes } from "../lib/flights/airlabs.ts";
import { Trip } from "../lib/models/Trip.ts";
import { validateTripForm } from "../lib/validators/trip-form.ts";

const fixture = {
  destination: "אתונה",
  origin: "תל אביב",
  departureDate: "2026-12-20",
  returnDate: "2026-12-24",
  travelers: "2",
  budget: "4242",
};

const idleSaveState: SaveTripState = {
  ok: null,
  message: null,
  values: null,
};

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@");
}

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

function sameDay(date: Date, isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

let createdId: string | null = null;

try {
  await connectDB();
  const invalid = await saveTripDetails(
    idleSaveState,
    formData({
      ...fixture,
      destination: "",
      originCityCode: "",
      destinationCityCode: "",
    }),
  );
  const invalidStored = await Trip.findOne({ origin: fixture.origin, destination: "" });

  const originalCreate = Trip.create.bind(Trip);
  let databaseFailure: { ok: false; code: "invalid" | "database" } | { ok: true; id: string };
  try {
    Trip.create = (async () => {
      throw new Error("mongodb+srv://user:secret@cluster.example.net/test");
    }) as typeof Trip.create;
    databaseFailure = await saveTrip({
      destination: fixture.destination,
      origin: fixture.origin,
      originCityCode: "TLV",
      destinationCityCode: "ATH",
      departureDate: new Date(2026, 11, 20),
      returnDate: new Date(2026, 11, 24),
      travelers: Number(fixture.travelers),
      budget: Number(fixture.budget),
    } satisfies NewTrip);
  } finally {
    Trip.create = originalCreate as typeof Trip.create;
  }

  const validated = validateTripForm(formData(fixture));
  if (!validated.ok) {
    throw new Error("הנתונים התקינים לא עברו את בדיקת הטופס.");
  }

  const [originCity, destinationCity] = await Promise.all([
    searchCityCodes(validated.data.origin),
    searchCityCodes(validated.data.destination),
  ]);
  if (!originCity.ok || !destinationCity.ok) {
    throw new Error("לא התקבלו קודי ערים לבדיקה.");
  }

  const created = await saveTrip({
    ...validated.data,
    originCityCode: originCity.city.cityCode,
    destinationCityCode: destinationCity.city.cityCode,
  });
  if (!created.ok) {
    throw new Error("שמירת טיול הבדיקה נכשלה.");
  }

  createdId = created.id;
  const stored = await getTripById(createdId);
  const trip = stored.ok ? stored.trip : null;
  const retrieved =
    trip !== null &&
    trip.id === createdId &&
    trip.destination === fixture.destination &&
    trip.origin === fixture.origin &&
    trip.originCityCode === originCity.city.cityCode &&
    trip.destinationCityCode === destinationCity.city.cityCode &&
    sameDay(trip.departureDate, fixture.departureDate) &&
    sameDay(trip.returnDate, fixture.returnDate) &&
    trip.travelers === Number(fixture.travelers) &&
    trip.budget === Number(fixture.budget) &&
    trip.createdAt instanceof Date &&
    trip.updatedAt instanceof Date;

  console.log(
    JSON.stringify({
      invalidBlocked: invalid.ok === false && invalidStored === null,
      databaseFailureHandled: databaseFailure.ok === false && databaseFailure.code === "database",
      saved: true,
      retrieved,
      leaked: false,
    }),
  );

  if (!retrieved) {
    process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({ failed: true, message: redact(error instanceof Error ? error.message : error) }));
  process.exitCode = 1;
} finally {
  try {
    if (createdId) {
      const removed = await deleteTripById(createdId);
      const after = await getTripById(createdId);
      console.log(JSON.stringify({ removed, gone: after.ok && after.trip === null }));
      if (!removed || !after.ok || after.trip !== null) {
        process.exitCode = 1;
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}
