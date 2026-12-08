"use server";

import { searchCityCodes, type CityCodeMatch } from "@/lib/flights/airlabs";
import { tripSaveLimit, tripSaveWindowMs } from "@/lib/db/guard-settings";
import { consumeRateLimit } from "@/lib/db/rate-limit";
import { saveTrip } from "@/lib/db/trips";
import {
  readAuthenticatedUserId,
  readClientRateLimitKey,
  readOwnerKey,
} from "@/lib/security/request-identity";
import { tripFields, validateTripForm } from "@/lib/validators/trip-form";

type TripFormValues = Record<(typeof tripFields)[number], string>;

export type SaveTripState = {
  ok: boolean | null;
  message: string | null;
  values: TripFormValues | null;
};

const invalidMessage = "לא ניתן לשמור טיול עם פרטים לא תקינים.";
const missingCodesMessage = "לא ניתן לשמור טיול לפני שנמצאו קודי הערים.";
const databaseMessage = "שמירת הטיול נכשלה. נסו שוב מאוחר יותר.";
const saveLimitMessage = "חרגנו ממגבלת השמירות. נסו שוב מאוחר יותר.";
const savedMessage = "הטיול נשמר.";

export async function saveTripDetails(
  _previous: SaveTripState,
  formData: FormData,
): Promise<SaveTripState> {
  const values = readSubmittedValues(formData);
  const result = validateTripForm(formData);
  if (!result.ok) {
    return { ok: false, message: invalidMessage, values };
  }

  const rateLimitKey = await readClientRateLimitKey();
  const saveLimit = await consumeRateLimit(
    "trip-save",
    rateLimitKey,
    tripSaveLimit,
    tripSaveWindowMs,
  );
  if (saveLimit === "limited") {
    return { ok: false, message: saveLimitMessage, values };
  }
  if (saveLimit === "unavailable") {
    return { ok: false, message: databaseMessage, values };
  }

  const [originCity, destinationCity] = await Promise.all([
    resolveCity(
      result.data.origin,
      readOptionalValue(formData, "originCityCode"),
      rateLimitKey,
    ),
    resolveCity(
      result.data.destination,
      readOptionalValue(formData, "destinationCityCode"),
      rateLimitKey,
    ),
  ]);

  if (originCity.status === "service") {
    return { ok: false, message: originCity.message, values };
  }

  if (destinationCity.status === "service") {
    return { ok: false, message: destinationCity.message, values };
  }

  if (originCity.status !== "resolved" || destinationCity.status !== "resolved") {
    return { ok: false, message: missingCodesMessage, values };
  }

  const userId = await readAuthenticatedUserId();
  const saved = await saveTrip(
    {
      ...result.data,
      originCityCode: originCity.city.cityCode,
      destinationCityCode: destinationCity.city.cityCode,
    },
    userId ? `user:${userId}` : await readOwnerKey(),
    userId,
  );

  if (!saved.ok) {
    return {
      ok: false,
      message: saved.code === "invalid" ? missingCodesMessage : databaseMessage,
      values,
    };
  }

  return { ok: true, message: savedMessage, values };
}

function readSubmittedValues(formData: FormData): TripFormValues {
  const values = {} as TripFormValues;

  for (const field of tripFields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }

  return values;
}

function readOptionalValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

type CityResolution =
  | { status: "resolved"; city: CityCodeMatch }
  | { status: "unresolved" }
  | { status: "service"; message: string };

async function resolveCity(
  cityName: string,
  selectedCode: string,
  rateLimitKey: string,
): Promise<CityResolution> {
  const result = await searchCityCodes(cityName, { rateLimitKey });
  if (result.ok) {
    return { status: "resolved", city: result.city };
  }

  if (result.code === "multiple") {
    const chosen = (result.cities ?? []).find(
      (city) => city.cityCode === selectedCode.trim().toUpperCase(),
    );
    if (chosen) {
      return { status: "resolved", city: chosen };
    }

    return { status: "unresolved" };
  }

  if (result.code === "not_found" || result.code === "invalid_query") {
    return { status: "unresolved" };
  }

  return { status: "service", message: result.message };
}
