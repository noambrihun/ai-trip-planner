"use server";

import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { reverifyOwnedUnverifiedPlaces } from "@/lib/google-maps/reverify-owned-places";

export type ReverifyPlacesState = {
  ok: boolean;
  attempted: number;
  verified: number;
  message: string | null;
};

export async function reverifyPlacesAction(tripId: string): Promise<ReverifyPlacesState> {
  await connection();
  const viewer = await readCurrentUser();
  const result = await reverifyOwnedUnverifiedPlaces({
    userId: viewer?.userId ?? null,
    tripId: typeof tripId === "string" ? tripId : "",
  });

  if (!result.ok) {
    return { ok: false, attempted: 0, verified: 0, message: result.message };
  }

  revalidatePath(`/my-trips/${tripId}`);
  return {
    ok: true,
    attempted: result.attempted,
    verified: result.verified,
    message:
      result.verified > 0
        ? `אומתו מחדש ${result.verified} מקומות.`
        : "לא נמצאו מקומות חדשים לאימות.",
  };
}
