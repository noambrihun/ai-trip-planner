import {
  listDayMapCandidates,
  mapZoomForMarkerCount,
  missingMapPlacesMessage,
} from "../lib/itinerary/map-places.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import type { ItineraryActivity, ItineraryDay } from "../lib/validators/itinerary-response.ts";

function activity(title: string, verified: boolean, startTime: string): ItineraryActivity {
  return {
    startTime,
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
      placeId: verified ? `ChIJ${title.replace(/\s/g, "")}01` : null,
      matchStatus: verified ? "verified" : "not_found",
    },
  };
}

const day: ItineraryDay = {
  date: "2027-06-01",
  title: "יום",
  summary: "סיכום",
  morning: [activity("Morning", true, "09:00")],
  afternoon: [activity("Afternoon", false, "13:00")],
  evening: [activity("Evening", true, "18:00")],
};

const candidates = listDayMapCandidates(day);
const report = {
  keepsActivityList: candidates.length === 3 && candidates[1]?.originalName === "Afternoon",
  visitOrder:
    candidates.map((item) => item.visitNumber).join(",") === "1,2,3" &&
    candidates[0]?.title === "Morning" &&
    candidates[2]?.title === "Evening",
  skipsUnverifiedNumber:
    candidates[1]?.verified === false && candidates[1]?.visitNumber === 2,
  missingMessage:
    missingMapPlacesMessage(1, 3) ===
    "חלק מהאטרקציות אינן זמינות במפה. מוצגות 2 מתוך 3.",
  allMissing:
    missingMapPlacesMessage(3, 3) === "אין אטרקציות מאומתות עם מיקום להצגה במפה ביום זה.",
  noMissing: missingMapPlacesMessage(0, 3) === null,
  singleZoom: mapZoomForMarkerCount(1) === 15,
  multiZoom: mapZoomForMarkerCount(3) === null,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
