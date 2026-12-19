"use server";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { generateItineraryForUser } from "@/lib/ai/generate-itinerary";
import { readCurrentUser } from "@/lib/auth/current-user";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import type { ItineraryRequestErrors } from "@/lib/validators/itinerary-request";

export type GenerateItineraryState = {
  message: string | null;
  fieldErrors: ItineraryRequestErrors;
  interests: string[];
};

const loginMessage = "יש להתחבר כדי ליצור מסלול.";
const unavailableMessage = "יצירת המסלול אינה זמינה כרגע. נסו שוב מאוחר יותר.";

export async function generateTripItinerary(
  _previous: GenerateItineraryState,
  formData: FormData,
): Promise<GenerateItineraryState> {
  await connection();
  const tripId = readField(formData, "tripId");
  const interests = formData
    .getAll("interests")
    .filter((value): value is string => typeof value === "string");

  const viewer = await readCurrentUser();
  if (!viewer) {
    return { message: loginMessage, fieldErrors: {}, interests };
  }

  const result = await generateItineraryForUser({
    userId: viewer.userId,
    tripId,
    interests,
    ipKey: await readClientRateLimitKey(),
  });

  if (result.ok) {
    redirect(`/my-trips/${tripId}`);
  }

  if (result.code === "invalid") {
    return {
      message: result.message,
      fieldErrors: result.fieldErrors ?? {},
      interests,
    };
  }

  return {
    message: result.message || unavailableMessage,
    fieldErrors: {},
    interests,
  };
}

function readField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
