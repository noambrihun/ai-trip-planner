import * as z from "zod";
import {
  invalidItinerarySettingsMessage,
  isItineraryInterestId,
  itineraryInterests,
  readItinerarySettings,
  type ItineraryInterestId,
} from "@/lib/ai/itinerary-settings";
import {
  validateTripForm,
  type TripFormErrors,
  type ValidTripForm,
} from "@/lib/validators/trip-form";

const emptyInterestsMessage = "יש לבחור לפחות תחום עניין אחד.";
const unknownInterestMessage = "תחום העניין שנבחר אינו מוכר.";
const duplicateInterestMessage = "כל תחום עניין יכול להיבחר פעם אחת.";
const tooManyInterestsMessage = "אפשר לבחור רק תחומי עניין מהרשימה.";
const invalidTripMessage = "לא ניתן ליצור מסלול עם פרטים לא תקינים.";

const interestListSchema = z
  .array(z.string())
  .min(1, { error: emptyInterestsMessage })
  .max(itineraryInterests.length, { error: tooManyInterestsMessage })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();

    for (const value of values) {
      if (!isItineraryInterestId(value)) {
        ctx.addIssue({
          code: "custom",
          message: unknownInterestMessage,
        });
        continue;
      }

      if (seen.has(value)) {
        ctx.addIssue({
          code: "custom",
          message: duplicateInterestMessage,
        });
      }

      seen.add(value);
    }
  }, { when: () => true });

export type ItineraryRequest = ValidTripForm & {
  interests: ItineraryInterestId[];
  days: number;
};

export type ItineraryRequestErrors = TripFormErrors & {
  interests?: string[];
};

export type ItineraryRequestValidation =
  | { ok: true; data: ItineraryRequest }
  | { ok: false; message: string; errors: ItineraryRequestErrors };

export function validateOwnedTripItineraryRequest(
  trip: ValidTripForm,
  interests: readonly string[],
): ItineraryRequestValidation {
  const settings = readItinerarySettings();
  const parsedInterests = parseInterestValues(interests);

  if (!settings.ok) {
    return {
      ok: false,
      message: settings.message || invalidItinerarySettingsMessage,
      errors: parsedInterests.ok ? {} : { interests: parsedInterests.errors },
    };
  }

  if (!parsedInterests.ok) {
    return {
      ok: false,
      message: invalidTripMessage,
      errors: { interests: parsedInterests.errors },
    };
  }

  const days = inclusiveDays(trip.departureDate, trip.returnDate);
  if (days > settings.settings.maxDays) {
    return {
      ok: false,
      message: invalidTripMessage,
      errors: {
        returnDate: [`מסלול יכול להימשך עד ${settings.settings.maxDays} ימים.`],
      },
    };
  }

  return {
    ok: true,
    data: {
      ...trip,
      interests: parsedInterests.ids,
      days,
    },
  };
}

export function validateItineraryRequest(formData: FormData): ItineraryRequestValidation {
  const settings = readItinerarySettings();
  const trip = validateTripForm(formData);
  const interests = parseInterests(formData);
  const errors: ItineraryRequestErrors = trip.ok ? {} : { ...trip.errors };

  if (!interests.ok) {
    errors.interests = interests.errors;
  }

  if (!settings.ok) {
    return {
      ok: false,
      message: settings.message || invalidItinerarySettingsMessage,
      errors,
    };
  }

  if (!trip.ok || !interests.ok) {
    return { ok: false, message: invalidTripMessage, errors };
  }

  const days = inclusiveDays(trip.data.departureDate, trip.data.returnDate);
  if (days > settings.settings.maxDays) {
    return {
      ok: false,
      message: invalidTripMessage,
      errors: {
        returnDate: [`מסלול יכול להימשך עד ${settings.settings.maxDays} ימים.`],
      },
    };
  }

  return {
    ok: true,
    data: {
      ...trip.data,
      interests: interests.ids,
      days,
    },
  };
}

function parseInterests(formData: FormData):
  | { ok: true; ids: ItineraryInterestId[] }
  | { ok: false; errors: string[] } {
  const values = formData
    .getAll("interests")
    .filter((value): value is string => typeof value === "string");
  return parseInterestValues(values);
}

function parseInterestValues(values: readonly string[]):
  | { ok: true; ids: ItineraryInterestId[] }
  | { ok: false; errors: string[] } {
  const parsed = interestListSchema.safeParse([...values]);

  if (!parsed.success) {
    return { ok: false, errors: uniqueMessages(parsed.error.issues.map((issue) => issue.message)) };
  }

  return { ok: true, ids: parsed.data.filter(isItineraryInterestId) };
}

function inclusiveDays(departure: Date, returnDate: Date) {
  const start = Date.UTC(departure.getFullYear(), departure.getMonth(), departure.getDate());
  const end = Date.UTC(returnDate.getFullYear(), returnDate.getMonth(), returnDate.getDate());
  return Math.round((end - start) / 86_400_000) + 1;
}

function uniqueMessages(messages: string[]) {
  const unique: string[] = [];

  for (const message of messages) {
    if (!unique.includes(message)) {
      unique.push(message);
    }
  }

  return unique;
}
