import {
  formatRouteDistance,
  formatRouteDuration,
  formatRouteResultLine,
  readTransitButtonState,
  routeTravelModeLabels,
} from "../lib/itinerary/route-display.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ItineraryActivity } from "../lib/validators/itinerary-response.ts";

function activity(input: Partial<ItineraryActivity>): ItineraryActivity {
  return {
    startTime: "10:00",
    endTime: "11:00",
    durationMinutes: 60,
    title: "מוזיאון",
    originalName: "Museum",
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

const now = new Date("2027-01-01T10:00:00Z");
const withEndTime = readTransitButtonState("2027-01-07", activity({ endTime: "11:30" }), now);
const withDuration = readTransitButtonState(
  "2027-01-07",
  activity({ endTime: null, durationMinutes: 45 }),
  now,
);
const missingTime = readTransitButtonState(
  "2027-01-07",
  activity({ endTime: null, durationMinutes: null }),
  now,
);
const outsideWindow = readTransitButtonState("2027-06-01", activity({}), now);
const nearWindow = readTransitButtonState("2027-04-10", activity({}), now);

const report = {
  walkLabel: routeTravelModeLabels.WALK === "הליכה",
  driveLabel: routeTravelModeLabels.DRIVE === "מונית / רכב",
  transitLabel: routeTravelModeLabels.TRANSIT === "תחבורה ציבורית",
  shortDuration: formatRouteDuration(45) === "פחות מדקה",
  twelveMinutes: formatRouteDuration(720) === "12 דקות",
  oneMinute: formatRouteDuration(60) === "דקה",
  meters: formatRouteDistance(900) === "900 מטר",
  kilometers: formatRouteDistance(3200) === "3.2 ק\"מ",
  wholeKilometers: formatRouteDistance(5000) === "5 ק\"מ",
  walkLine: formatRouteResultLine("WALK", 720, 900) === "הליכה | 12 דקות | 900 מטר",
  driveLine: formatRouteResultLine("DRIVE", 480, 3200) === "מונית / רכב | 8 דקות | 3.2 ק\"מ",
  transitLine:
    formatRouteResultLine("TRANSIT", 1500, 5400) === "תחבורה ציבורית | 25 דקות | 5.4 ק\"מ",
  transitUsesEndTime: withEndTime.enabled,
  transitUsesDuration: withDuration.enabled,
  transitDisabledWithoutTime:
    !missingTime.enabled &&
    missingTime.message === "חסרה שעת סיום לפעילות, ולכן אי אפשר לחשב תחבורה ציבורית.",
  transitDisabledOutsideWindow:
    !outsideWindow.enabled &&
    outsideWindow.message === "מועד הטיול מחוץ לחלון שבו Google מחשב תחבורה ציבורית.",
  transitEnabledNearWindow: nearWindow.enabled,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
