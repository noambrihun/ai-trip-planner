import {
  findConsecutiveVerifiedPair,
  flattenDayActivities,
  flattenItineraryDay,
  listEligibleRouteOrigins,
} from "../lib/itinerary/route-legs.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ItineraryActivity, ValidatedItinerary } from "../lib/validators/itinerary-response.ts";

function activity(title: string, verified: boolean): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime: "11:00",
    durationMinutes: 60,
    title,
    originalName: title,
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
    place: {
      ...emptyItineraryPlace(),
      placeId: verified ? `ChIJ${title}0001` : null,
      matchStatus: verified ? "verified" : "not_found",
    },
  };
}

const itinerary: ValidatedItinerary = {
  schemaVersion: 2,
  tripSummary: "סיכום",
  tripNotes: null,
  days: [
    {
      date: "2027-06-01",
      title: "יום",
      summary: "סיכום",
      morning: [activity("Museum", true), activity("Bridge", true)],
      afternoon: [activity("Cafe", false)],
      evening: [activity("View", true)],
    },
    {
      date: "2027-06-02",
      title: "יום שני",
      summary: "סיכום",
      morning: [activity("Park", true)],
      afternoon: [],
      evening: [],
    },
  ],
};

const crossPartDay = {
  date: "2027-06-03",
  title: "יום שלישי",
  summary: "סיכום",
  morning: [activity("Start", true)],
  afternoon: [activity("Middle", true)],
  evening: [activity("End", true)],
};

const flattened = flattenDayActivities(itinerary, "2027-06-01");
const first = findConsecutiveVerifiedPair(itinerary, { date: "2027-06-01", part: "morning", index: 0 });
const unverified = findConsecutiveVerifiedPair(itinerary, { date: "2027-06-01", part: "morning", index: 1 });
const last = findConsecutiveVerifiedPair(itinerary, { date: "2027-06-01", part: "evening", index: 0 });
const otherDay = findConsecutiveVerifiedPair(itinerary, { date: "2027-06-02", part: "morning", index: 0 });
const eligible = listEligibleRouteOrigins(itinerary.days[0]!);
const crossPartEligible = listEligibleRouteOrigins(crossPartDay);
const flattenedDay = flattenItineraryDay(itinerary.days[0]!);

const report = {
  flattenedOrder: flattened.map((item) => item.activity.title).join(",") === "Museum,Bridge,Cafe,View",
  flattenedDayOrder: flattenedDay.map((item) => item.activity.title).join(",") === "Museum,Bridge,Cafe,View",
  consecutiveOk: first.ok && first.destination.activity.title === "Bridge",
  unverifiedBlocked: !unverified.ok && unverified.code === "not_verified",
  noNextDayHop: !last.ok && last.code === "not_found",
  singleActivityNoPair: !otherDay.ok && otherDay.code === "not_found",
  eligibleOnlyMuseum: eligible.map((item) => item.activity.title).join(",") === "Museum",
  noSkipUnverified: !eligible.some((item) => item.activity.title === "Bridge" || item.activity.title === "Cafe"),
  crossPartOrigins: crossPartEligible.map((item) => `${item.part}:${item.activity.title}`).join(",") === "morning:Start,afternoon:Middle",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
