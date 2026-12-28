import { readDemoItinerary } from "../lib/ai/itinerary-demo.ts";
import {
  activityDisplayText,
  activitySourceLinks,
  formatActivityDuration,
  formatActivityTime,
  shouldShowPrice,
} from "../lib/itinerary/activity-display.ts";
import { parseDisplayLinks } from "../lib/itinerary/display-links.ts";

const demo = readDemoItinerary();
const morning = demo.ok ? demo.itinerary.days[0]?.morning : null;
const museum = morning?.[0];
const walk = morning?.[1];
const eveningUnknown = demo.ok ? demo.itinerary.days[0]?.evening[0] : null;
const museumLinks = museum ? activitySourceLinks(museum) : [];
const duplicateText = museum
  ? activityDisplayText("ביקור במוזיאון (example.com)", museumLinks)
  : "";
const mixed = parseDisplayLinks("Jardin des Tuileries ליד גני טווילרי");

const report = {
  demoReady:
    demo.ok &&
    demo.itinerary.schemaVersion === 2 &&
    demo.itinerary.days.length === 2 &&
    morning?.length === 2 &&
    Boolean(demo.itinerary.tripNotes),
  unknownPriceHidden: eveningUnknown ? shouldShowPrice(eveningUnknown) === false : false,
  knownPriceShown: museum ? shouldShowPrice(museum) === true : false,
  missingTipHidden: walk?.tip === null,
  durationShown: formatActivityDuration(90) === "כשעה ו־30 דקות",
  timeRange: museum ? formatActivityTime(museum) === "09:30–11:00" : false,
  originalNameLtr: museum?.originalName === "Demo Museum",
  oneSource:
    museumLinks.length === 1 && museumLinks[0]?.href === "https://example.com/museum",
  parentheticalRemoved: duplicateText === "ביקור במוזיאון",
  hebrewEnglishKept: mixed.text.includes("Jardin des Tuileries") && mixed.text.includes("טווילרי"),
  mapFieldsStayEmpty:
    museum?.place.placeId === null &&
    museum.place.latitude === null &&
    walk?.place.longitude === null,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
