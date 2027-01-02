import { recommendFromQuotes, recommendRouteModes } from "../lib/itinerary/route-recommend.ts";
import { formatLateArrivalWarning } from "../lib/itinerary/route-display.ts";
import { durationSecondsToMinutes, readRouteGap, routeFitsSchedule } from "../lib/itinerary/route-gap.ts";
import type { ComputeOwnedRouteResult } from "../lib/google-maps/compute-owned-route.ts";
import type { RouteTravelMode } from "../lib/google-maps/route-types.ts";

function ok(mode: RouteTravelMode, minutes: number, meters = 1000): ComputeOwnedRouteResult {
  return {
    ok: true,
    travelMode: mode,
    durationSeconds: minutes * 60,
    distanceMeters: meters,
  };
}

function fail(code: "no_route" | "limited"): ComputeOwnedRouteResult {
  return { ok: false, code, message: code };
}

async function run(
  gapMinutes: number,
  transitEnabled: boolean,
  results: Partial<Record<RouteTravelMode, ComputeOwnedRouteResult>>,
) {
  return recommendRouteModes({
    gapMinutes,
    transitEnabled,
    compute: async (mode) => results[mode] ?? fail("no_route"),
  });
}

const shortWalk = await run(40, true, {
  WALK: ok("WALK", 12, 900),
  TRANSIT: ok("TRANSIT", 20, 2000),
  DRIVE: ok("DRIVE", 8, 3000),
});
const walkFasterThanTransit = await run(50, true, {
  WALK: ok("WALK", 22, 1700),
  TRANSIT: ok("TRANSIT", 28, 2400),
  DRIVE: ok("DRIVE", 10, 4000),
});
const walkSlowerThanTransit = await run(50, true, {
  WALK: ok("WALK", 22, 1700),
  TRANSIT: ok("TRANSIT", 16, 2400),
  DRIVE: ok("DRIVE", 10, 4000),
});
const longWalk = await run(50, true, {
  WALK: ok("WALK", 35, 2800),
  TRANSIT: ok("TRANSIT", 18, 3000),
  DRIVE: ok("DRIVE", 12, 5000),
});
const transitDisabled = await run(50, false, {
  WALK: ok("WALK", 22, 1700),
  DRIVE: ok("DRIVE", 10, 4000),
});
const transitUnavailable = await run(50, true, {
  WALK: ok("WALK", 22, 1700),
  TRANSIT: fail("no_route"),
  DRIVE: ok("DRIVE", 10, 4000),
});
const noTime = await run(20, true, {
  WALK: ok("WALK", 18, 1400),
  TRANSIT: ok("TRANSIT", 16, 2000),
  DRIVE: ok("DRIVE", 15, 3000),
});
const quotaStop = await run(40, true, {
  WALK: fail("limited"),
});

const gap = readRouteGap(
  "2027-06-01",
  { startTime: "10:00", endTime: "11:00", durationMinutes: 60 },
  "11:15",
);
const late =
  gap.ok && durationSecondsToMinutes(1500) !== null
    ? formatLateArrivalWarning(durationSecondsToMinutes(1500) ?? 0, gap.gapMinutes)
    : "";

const report = {
  shortWalkStops:
    shortWalk.ok &&
    shortWalk.recommended &&
    shortWalk.travelMode === "WALK" &&
    shortWalk.calls.join(",") === "WALK",
  walkPreferredWhenFaster:
    walkFasterThanTransit.ok &&
    walkFasterThanTransit.recommended &&
    walkFasterThanTransit.travelMode === "WALK" &&
    walkFasterThanTransit.calls.join(",") === "WALK,TRANSIT",
  transitWhenWalkSlower:
    walkSlowerThanTransit.ok &&
    walkSlowerThanTransit.recommended &&
    walkSlowerThanTransit.travelMode === "TRANSIT",
  longWalkUsesTransit:
    longWalk.ok && longWalk.recommended && longWalk.travelMode === "TRANSIT",
  skipDisabledTransit:
    transitDisabled.ok &&
    transitDisabled.recommended &&
    transitDisabled.travelMode === "WALK" &&
    !transitDisabled.calls.includes("TRANSIT"),
  walkWhenTransitMissing:
    transitUnavailable.ok &&
    transitUnavailable.recommended &&
    transitUnavailable.travelMode === "WALK",
  warnWhenNoFit: noTime.ok && !noTime.recommended,
  hardFailureStops: !quotaStop.ok && quotaStop.code === "limited" && quotaStop.calls.join(",") === "WALK",
  quoteWalkUnderFifteen: recommendFromQuotes({
    gapMinutes: 40,
    walk: { travelMode: "WALK", durationSeconds: 720, distanceMeters: 900 },
    transit: null,
    drive: null,
  }).travelMode === "WALK",
  manualLateWarning:
    gap.ok &&
    !routeFitsSchedule(1500, gap.gapMinutes) &&
    late === "זמן ההגעה המשוער הוא 25 דקות, אך נותרו רק 15 דקות עד הפעילות הבאה. קיים סיכון לאיחור.",
  manualEnoughTime: routeFitsSchedule(300, 20) === true,
  missingGapNoWarning: !readRouteGap(
    "2027-06-01",
    { startTime: "10:00", endTime: null, durationMinutes: null },
    "11:15",
  ).ok,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
