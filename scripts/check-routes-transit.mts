import {
  isWithinTransitWindow,
  localDateTimeToUtcIso,
  resolveLocalDeparture,
} from "../lib/itinerary/transit-departure.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ItineraryActivity } from "../lib/validators/itinerary-response.ts";

function activity(input: Partial<ItineraryActivity>): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime: null,
    durationMinutes: null,
    title: "גשר",
    originalName: "Charles Bridge",
    category: "attraction",
    area: null,
    description: "תיאור",
    highlight: null,
    whatToDo: null,
    transport: null,
    tip: null,
    sourceUrl: null,
    price: {
      availability: "unknown",
      kind: "estimate",
      scope: null,
      amount: null,
      currency: null,
      sourceUrl: null,
    },
    place: emptyItineraryPlace(),
    ...input,
  };
}

const withEnd = resolveLocalDeparture("2027-06-01", activity({ endTime: "11:30" }));
const withDuration = resolveLocalDeparture("2027-06-01", activity({ durationMinutes: 45 }));
const missing = resolveLocalDeparture("2027-06-01", activity({}));
const overnight = resolveLocalDeparture("2027-06-01", activity({ startTime: "23:30", durationMinutes: 45 }));

const winter = localDateTimeToUtcIso("2027-01-15", "10:00", "Europe/Prague");
const summer = localDateTimeToUtcIso("2027-07-15", "10:00", "Europe/Prague");
const now = new Date("2026-12-30T12:00:00Z");
const inWindow = isWithinTransitWindow("2027-03-01T09:00:00Z", now);
const tooFar = isWithinTransitWindow("2027-05-01T09:00:00Z", now);

const report = {
  usesEndTime: withEnd.ok && withEnd.time === "11:30",
  usesDuration: withDuration.ok && withDuration.time === "10:45",
  missingEndRejected: !missing.ok && missing.code === "missing_end_time",
  overnightRejected: !overnight.ok && overnight.code === "invalid_departure_time",
  winterOffset: winter === "2027-01-15T09:00:00Z",
  summerDst: summer === "2027-07-15T08:00:00Z",
  windowOk: inWindow,
  windowTooFar: !tooFar,
  notCurrentTime: winter !== now.toISOString().replace(/\.\d{3}Z$/, "Z"),
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
