import { matchPlaceCandidates } from "../lib/google-maps/place-matcher.ts";
import { readMapsSettings } from "../lib/google-maps/maps-settings.ts";
import { searchPlacesText, type PlacesFetch } from "../lib/google-maps/places.ts";
import { emptyItineraryPlace } from "../lib/itinerary/normalize-itinerary.ts";
import { buildActivityPlaceQuery } from "../lib/itinerary/place-query.ts";
import type { PlaceCandidate, PlaceSearchContext } from "../lib/google-maps/place-types.ts";
import type { ItineraryActivity } from "../lib/validators/itinerary-response.ts";

const destination = "פראג";
const context: PlaceSearchContext = {
  destination,
  countryCode: null,
};

const activity: ItineraryActivity = {
  startTime: "10:00",
  endTime: null,
  durationMinutes: 60,
  title: "גשר קארל",
  originalName: "Charles Bridge",
  category: "attraction",
  area: null,
  description: "ביקור בגשר קארל בפראג.",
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
};

const settings = readMapsSettings();
const query = buildActivityPlaceQuery(activity, context);

let googleRequests = 0;
let httpStatus: number | null = null;
let networkError = false;

const fetchOnce: PlacesFetch = async (input, init) => {
  googleRequests += 1;
  if (googleRequests > 1) {
    throw new Error("blocked-extra-google-request");
  }

  try {
    const response = await fetch(input, init);
    httpStatus = response.status;
    return response;
  } catch (error) {
    networkError = true;
    throw error;
  }
};

function fail(reason: string, extra: Record<string, unknown> = {}) {
  const report = {
    ok: false,
    destination,
    query: query.query,
    searchable: query.searchable,
    googleRequests,
    httpStatus,
    matchStatus: extra.matchStatus ?? null,
    placeId: extra.placeId ?? null,
    reason,
    ...extra,
  };
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = 1;
}

if (!settings.ok) {
  fail("הגדרות אימות המקומות אינן תקינות.");
} else if (!settings.settings.enabled) {
  fail("שירות Places כבוי, או שחסר מפתח שרת תקין.");
} else if (!query.searchable || !query.query) {
  fail("בניית שאילתת החיפוש דילגה על המקום.");
} else {
  const search = await searchPlacesText(query.query, {
    fetch: fetchOnce,
    timeoutMs: settings.settings.requestTimeoutMs,
  });

  if (googleRequests > 1) {
    fail("הבדיקה עצרה כי זוהתה יותר מבקשת Google אחת.");
  } else if (!search.ok) {
    fail(searchFailureReason(httpStatus, networkError, search.retryable), {
      retryable: search.retryable,
    });
  } else {
    const decision = matchPlaceCandidates(query, search.places, context);
    const verified = decision.status === "verified" && Boolean(decision.place?.id);
    const report = {
      ok: verified,
      destination,
      query: query.query,
      googleRequests,
      httpStatus,
      candidateCount: search.places.length,
      candidates: search.places.map(publicCandidate),
      matchStatus: decision.status,
      placeId: decision.status === "verified" ? decision.place?.id ?? null : null,
      reason: verified
        ? "המקום אומת בהצלחה מול פונקציות החיפוש וההתאמה של הפרויקט."
        : matchFailureReason(query.name, query.originalName, search.places, decision.status),
    };

    const serialized = JSON.stringify(report, null, 2);
    if (containsSecret(serialized)) {
      fail("הבדיקה עצרה כדי לא לחשוף מידע רגיש.");
    } else {
      console.log(serialized);
      if (!verified) {
        process.exitCode = 1;
      }
    }
  }
}

function publicCandidate(place: PlaceCandidate) {
  return {
    placeId: place.id,
    displayName: place.displayName,
    formattedAddress: place.formattedAddress,
    primaryType: place.primaryType,
    businessStatus: place.businessStatus,
  };
}

function searchFailureReason(
  status: number | null,
  hadNetworkError: boolean,
  retryable: boolean,
) {
  if (hadNetworkError) {
    return "החיפוש נכשל בגלל שגיאת רשת או timeout.";
  }
  if (status === 401 || status === 403) {
    return "Google דחה את הבקשה. ייתכן שהמפתח לא מורשה, או שהגבלת המפתח חוסמת את הסביבה המקומית.";
  }
  if (status === 429) {
    return "Google החזיר חריגה ממכסת הבקשות.";
  }
  if (status !== null && status >= 400) {
    return `Google החזיר סטטוס HTTP ${status}.`;
  }
  if (status === 200) {
    return "Google החזיר תשובה, אבל פענוח התוצאה בפרויקט נכשל.";
  }
  if (retryable) {
    return "החיפוש נכשל באופן זמני, בלי סטטוס HTTP ברור.";
  }
  return "פונקציית החיפוש של הפרויקט החזירה כישלון.";
}

function matchFailureReason(
  name: string,
  originalName: string | null,
  places: PlaceCandidate[],
  status: string,
) {
  if (places.length === 0) {
    return "החיפוש הצליח, אבל לא נשארו מועמדים תקינים אחרי הסינון של הפרויקט.";
  }
  if (status === "ambiguous") {
    return "נמצאו כמה מועמדים דומים, ולכן ההתאמה סומנה כלא חד-משמעית.";
  }
  if (status === "skipped") {
    return "המקום סווג כפעילות כללית ולכן דולג.";
  }

  const names = places.map((place) => place.displayName).join(" | ");
  return [
    "החיפוש החזיר מועמדים, אבל אף מקום לא קיבל verified.",
    `השמות שנבדקו מול המועמדים: ${[originalName, name].filter(Boolean).join(" / ")}.`,
    `שמות המועמדים מ-Google: ${names}.`,
    "ייתכן שהעיר לא זוהתה בכתובת, או ששם המקום לא דומה מספיק לשם שחזר מ-Google.",
  ].join(" ");
}

function containsSecret(value: string) {
  const key = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  return Boolean(key && value.includes(key));
}
