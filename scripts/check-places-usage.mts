import { readMapsSettings } from "../lib/google-maps/maps-settings.ts";
import {
  consumeMapsUsage,
  memoryMapsUsageStore,
  readMemoryMapsUsage,
  resetMemoryMapsUsage,
} from "../lib/google-maps/maps-usage.ts";
import { jerusalemDayKey, jerusalemMonthKey } from "../lib/db/ai-usage.ts";

const previous = {
  enabled: process.env.GOOGLE_PLACES_ENABLED,
  searchItinerary: process.env.GOOGLE_PLACES_TEXT_SEARCH_PER_ITINERARY,
  detailsUser: process.env.GOOGLE_PLACES_DETAILS_PER_USER_DAY,
};

process.env.GOOGLE_PLACES_ENABLED = "true";
process.env.GOOGLE_MAPS_SERVER_API_KEY = process.env.GOOGLE_MAPS_SERVER_API_KEY || "test-server-key-not-real-0001";
process.env.GOOGLE_PLACES_TEXT_SEARCH_PER_ITINERARY = "2";
process.env.GOOGLE_PLACES_DETAILS_PER_USER_DAY = "1";

resetMemoryMapsUsage();
const settings = readMapsSettings();
if (!settings.ok) {
  throw new Error("settings");
}

const now = new Date("2099-06-15T12:00:00.000Z");
const first = await consumeMapsUsage(
  {
    sku: "textSearch",
    userId: "user-a",
    itineraryId: "itin-a",
    now,
    settings: settings.settings,
  },
  memoryMapsUsageStore,
);
const second = await consumeMapsUsage(
  {
    sku: "textSearch",
    userId: "user-a",
    itineraryId: "itin-a",
    now,
    settings: settings.settings,
  },
  memoryMapsUsageStore,
);
const retry = await consumeMapsUsage(
  {
    sku: "textSearch",
    userId: "user-a",
    itineraryId: "itin-a",
    now,
    settings: settings.settings,
  },
  memoryMapsUsageStore,
);
const detailsFirst = await consumeMapsUsage(
  {
    sku: "placeDetails",
    userId: "user-a",
    now,
    settings: settings.settings,
  },
  memoryMapsUsageStore,
);
const detailsSecond = await consumeMapsUsage(
  {
    sku: "placeDetails",
    userId: "user-a",
    now,
    settings: settings.settings,
  },
  memoryMapsUsageStore,
);

const day = jerusalemDayKey(now);
const month = jerusalemMonthKey(now);
const report = {
  settingsLoaded: settings.settings.textSearchPerItinerary === 2,
  firstAllowed: first === "allowed",
  secondAllowed: second === "allowed",
  retryCountedAndLimited: retry === "limited",
  searchCount:
    readMemoryMapsUsage(`textSearch:itinerary:itin-a`) === 2 &&
    readMemoryMapsUsage(`textSearch:month:${month}`) === 2 &&
    readMemoryMapsUsage(`textSearch:site:${day}`) === 2,
  detailsSeparate:
    detailsFirst === "allowed" &&
    detailsSecond === "limited" &&
    readMemoryMapsUsage(`placeDetails:user:user-a:${day}`) === 1 &&
    readMemoryMapsUsage(`textSearch:user:user-a:${day}`) === 2,
};

if (previous.enabled === undefined) delete process.env.GOOGLE_PLACES_ENABLED;
else process.env.GOOGLE_PLACES_ENABLED = previous.enabled;
if (previous.searchItinerary === undefined) delete process.env.GOOGLE_PLACES_TEXT_SEARCH_PER_ITINERARY;
else process.env.GOOGLE_PLACES_TEXT_SEARCH_PER_ITINERARY = previous.searchItinerary;
if (previous.detailsUser === undefined) delete process.env.GOOGLE_PLACES_DETAILS_PER_USER_DAY;
else process.env.GOOGLE_PLACES_DETAILS_PER_USER_DAY = previous.detailsUser;

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
