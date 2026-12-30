"use server";

import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { computeOwnedRoute } from "@/lib/google-maps/compute-owned-route";
import type { RouteTravelMode } from "@/lib/google-maps/route-types";
import { readClientRateLimitKey } from "@/lib/security/request-identity";

export type ComputeRouteState = {
  distanceMeters: number | null;
  durationSeconds: number | null;
  travelMode: RouteTravelMode | null;
  message: string | null;
};

export async function computeRouteAction(input: {
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
  travelMode: string;
}): Promise<ComputeRouteState> {
  await connection();
  const viewer = await readCurrentUser();
  const result = await computeOwnedRoute({
    userId: viewer?.userId ?? null,
    tripId: input.tripId,
    date: input.date,
    part: input.part,
    index: input.index,
    travelMode: input.travelMode,
    ipKey: await readClientRateLimitKey(),
  });

  if (result.ok) {
    return {
      distanceMeters: result.distanceMeters,
      durationSeconds: result.durationSeconds,
      travelMode: result.travelMode,
      message: null,
    };
  }

  return {
    distanceMeters: null,
    durationSeconds: null,
    travelMode: null,
    message: result.message,
  };
}
