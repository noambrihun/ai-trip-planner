import type { ComputeOwnedRouteResult } from "@/lib/google-maps/compute-owned-route";
import type { RouteErrorCode, RouteTravelMode } from "@/lib/google-maps/route-types";
import { durationSecondsToMinutes, routeFitsSchedule } from "@/lib/itinerary/route-gap";

export const walkPreferenceMinutes = 15;
export const walkCompareMaxMinutes = 30;

export type RouteModeQuote = {
  travelMode: RouteTravelMode;
  distanceMeters: number;
  durationSeconds: number;
};

export type RouteRecommendDecision =
  | {
      ok: true;
      recommended: true;
      travelMode: RouteTravelMode;
      distanceMeters: number;
      durationSeconds: number;
      explanation: string;
    }
  | {
      ok: true;
      recommended: false;
      travelMode: null;
      distanceMeters: null;
      durationSeconds: null;
      explanation: string;
    }
  | {
      ok: false;
      code: RouteErrorCode;
      message: string;
    };

const hardStopCodes = new Set<RouteErrorCode>([
  "unauthorized",
  "not_found",
  "not_verified",
  "invalid",
  "limited",
  "rate_limited",
  "duplicate",
  "unavailable",
  "timeout",
]);

export function isHardRouteFailure(code: RouteErrorCode) {
  return hardStopCodes.has(code);
}

export function recommendFromQuotes(input: {
  gapMinutes: number;
  walk: RouteModeQuote | null;
  transit: RouteModeQuote | null;
  drive: RouteModeQuote | null;
}): Extract<RouteRecommendDecision, { ok: true }> {
  const walkMinutes = input.walk ? durationSecondsToMinutes(input.walk.durationSeconds) : null;
  const transitMinutes = input.transit ? durationSecondsToMinutes(input.transit.durationSeconds) : null;
  const walkFits = input.walk ? routeFitsSchedule(input.walk.durationSeconds, input.gapMinutes) : false;
  const transitFits = input.transit ? routeFitsSchedule(input.transit.durationSeconds, input.gapMinutes) : false;
  const driveFits = input.drive ? routeFitsSchedule(input.drive.durationSeconds, input.gapMinutes) : false;

  if (input.walk && walkMinutes !== null && walkMinutes <= walkPreferenceMinutes && walkFits) {
    return recommend(input.walk, "ההליכה קצרה מ-15 דקות ויש מספיק זמן עד הפעילות הבאה.");
  }

  if (
    input.walk &&
    walkMinutes !== null &&
    walkMinutes <= walkCompareMaxMinutes &&
    walkFits &&
    (transitMinutes === null || walkMinutes < transitMinutes)
  ) {
    const explanation =
      walkMinutes <= walkPreferenceMinutes
        ? "ההליכה קצרה מ-15 דקות ויש מספיק זמן עד הפעילות הבאה."
        : `ההליכה אורכת ${walkMinutes} דקות, מהירה יותר מתחבורה ציבורית, ויש מספיק זמן למעבר.`;
    return recommend(input.walk, explanation);
  }

  if (input.transit && transitFits) {
    return recommend(input.transit, "התחבורה הציבורית מתאימה לזמן הפנוי עד הפעילות הבאה.");
  }

  if (input.drive && driveFits) {
    return recommend(input.drive, "מונית או רכב מתאימים לזמן הפנוי עד הפעילות הבאה.");
  }

  return {
    ok: true,
    recommended: false,
    travelMode: null,
    distanceMeters: null,
    durationSeconds: null,
    explanation: "אין מספיק זמן בין הפעילויות למעבר סביר. אפשר לבחור אמצעי ידנית או לבדוק את לוח הזמנים.",
  };
}

export async function recommendRouteModes(input: {
  gapMinutes: number;
  transitEnabled: boolean;
  compute: (travelMode: RouteTravelMode) => Promise<ComputeOwnedRouteResult>;
}): Promise<RouteRecommendDecision & { calls: RouteTravelMode[] }> {
  const calls: RouteTravelMode[] = [];

  const walkResult = await input.compute("WALK");
  calls.push("WALK");
  if (!walkResult.ok && isHardRouteFailure(walkResult.code)) {
    return { ok: false, code: walkResult.code, message: walkResult.message, calls };
  }
  const walk = walkResult.ok ? quote(walkResult) : null;
  const walkMinutes = walk ? durationSecondsToMinutes(walk.durationSeconds) : null;
  const walkFits = walk ? routeFitsSchedule(walk.durationSeconds, input.gapMinutes) : false;

  if (walk && walkMinutes !== null && walkMinutes <= walkPreferenceMinutes && walkFits) {
    return { ...recommendFromQuotes({ gapMinutes: input.gapMinutes, walk, transit: null, drive: null }), calls };
  }

  let transit: RouteModeQuote | null = null;
  const shouldCheckTransit =
    input.transitEnabled &&
    (walkMinutes === null || walkMinutes > walkPreferenceMinutes || !walkFits);

  if (shouldCheckTransit) {
    const transitResult = await input.compute("TRANSIT");
    calls.push("TRANSIT");
    if (!transitResult.ok && isHardRouteFailure(transitResult.code)) {
      return { ok: false, code: transitResult.code, message: transitResult.message, calls };
    }
    transit = transitResult.ok ? quote(transitResult) : null;
  }

  const afterTransit = recommendFromQuotes({
    gapMinutes: input.gapMinutes,
    walk,
    transit,
    drive: null,
  });
  if (afterTransit.recommended) {
    return { ...afterTransit, calls };
  }

  const driveResult = await input.compute("DRIVE");
  calls.push("DRIVE");
  if (!driveResult.ok && isHardRouteFailure(driveResult.code)) {
    return { ok: false, code: driveResult.code, message: driveResult.message, calls };
  }

  return {
    ...recommendFromQuotes({
      gapMinutes: input.gapMinutes,
      walk,
      transit,
      drive: driveResult.ok ? quote(driveResult) : null,
    }),
    calls,
  };
}

function quote(result: Extract<ComputeOwnedRouteResult, { ok: true }>): RouteModeQuote {
  return {
    travelMode: result.travelMode,
    distanceMeters: result.distanceMeters,
    durationSeconds: result.durationSeconds,
  };
}

function recommend(quoteValue: RouteModeQuote, explanation: string): Extract<RouteRecommendDecision, { ok: true }> {
  return {
    ok: true,
    recommended: true,
    travelMode: quoteValue.travelMode,
    distanceMeters: quoteValue.distanceMeters,
    durationSeconds: quoteValue.durationSeconds,
    explanation,
  };
}
