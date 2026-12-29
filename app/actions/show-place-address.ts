"use server";

import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { loadOwnedPlaceAddress } from "@/lib/google-maps/show-place-address";

export type ShowPlaceAddressState = {
  address: string | null;
  message: string | null;
};

const unavailableMessage = "לא ניתן להציג כתובת כרגע.";

export async function showPlaceAddress(input: {
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
}): Promise<ShowPlaceAddressState> {
  await connection();
  const viewer = await readCurrentUser();
  const result = await loadOwnedPlaceAddress({
    userId: viewer?.userId ?? null,
    tripId: input.tripId,
    date: input.date,
    part: input.part,
    index: input.index,
  });

  if (result.ok) {
    return { address: result.address, message: null };
  }

  return { address: null, message: unavailableMessage };
}
