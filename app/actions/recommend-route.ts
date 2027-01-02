"use server";

import { connection } from "next/server";
import { recommendOwnedRoute } from "@/lib/google-maps/recommend-owned-route";
import type { RouteTravelMode } from "@/lib/google-maps/route-types";
import { readCurrentUser } from "@/lib/auth/current-user";
import { readClientRateLimitKey } from "@/lib/security/request-identity";

export type RecommendRouteState = {
  recommended: boolean;
  distanceMeters: number | null;
  durationSeconds: number | null;
  travelMode: RouteTravelMode | null;
  explanation: string | null;
  message: string | null;
};

export async function recommendRouteAction(input: {
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
}): Promise<RecommendRouteState> {
  await connection();
  const viewer = await readCurrentUser();
  const result = await recommendOwnedRoute({
    userId: viewer?.userId ?? null,
    tripId: input.tripId,
    date: input.date,
    part: input.part,
    index: input.index,
    ipKey: await readClientRateLimitKey(),
  });

  if (!result.ok) {
    return {
      recommended: false,
      distanceMeters: null,
      durationSeconds: null,
      travelMode: null,
      explanation: null,
      message: result.message,
    };
  }

  return {
    recommended: result.recommended,
    distanceMeters: result.distanceMeters,
    durationSeconds: result.durationSeconds,
    travelMode: result.travelMode,
    explanation: result.explanation,
    message: result.recommended ? null : result.explanation,
  };
}
