import {
  durationSecondsToMinutes,
  readRouteGap,
  routeFitsSchedule,
  routeSafetyBufferMinutes,
} from "../lib/itinerary/route-gap.ts";

const withEnd = readRouteGap(
  "2027-06-01",
  { startTime: "10:00", endTime: "11:00", durationMinutes: 60 },
  "11:40",
);
const withDuration = readRouteGap(
  "2027-06-01",
  { startTime: "10:00", endTime: null, durationMinutes: 45 },
  "11:20",
);
const missing = readRouteGap(
  "2027-06-01",
  { startTime: "10:00", endTime: null, durationMinutes: null },
  "11:20",
);
const noGap = readRouteGap(
  "2027-06-01",
  { startTime: "10:00", endTime: "11:00", durationMinutes: 60 },
  "11:00",
);

const report = {
  bufferIsTen: routeSafetyBufferMinutes === 10,
  gapFromEndTime: withEnd.ok && withEnd.gapMinutes === 40,
  gapFromDuration: withDuration.ok && withDuration.gapMinutes === 35,
  missingSchedule: !missing.ok,
  nonPositiveGap: !noGap.ok,
  twelveMinutes: durationSecondsToMinutes(720) === 12,
  fitsWithBuffer: routeFitsSchedule(720, 22) === true,
  missesWithBuffer: routeFitsSchedule(720, 21) === false,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
