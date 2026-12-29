export type MapsSettings = {
  enabled: boolean;
  serverApiKey: string | null;
  textSearchPerItinerary: number;
  textSearchPerUserDay: number;
  textSearchPerSiteDay: number;
  textSearchPerSiteMonth: number;
  placeDetailsPerUserDay: number;
  placeDetailsPerSiteDay: number;
  placeDetailsPerSiteMonth: number;
  maxConcurrent: number;
  requestTimeoutMs: number;
  enrichmentTimeoutMs: number;
  generationBudgetMs: number;
  safetyMarginMs: number;
};

export type MapsSettingsResult =
  | { ok: true; settings: MapsSettings }
  | { ok: false; message: string };

export const invalidMapsSettingsMessage = "הגדרות אימות המקומות אינן תקינות.";

export function readMapsSettings(): MapsSettingsResult {
  assertServerOnly();

  const enabledFlag = readEnvValue("GOOGLE_PLACES_ENABLED");
  const serverApiKey = readServerApiKey();
  const development = process.env.NODE_ENV !== "production";
  const textSearchPerItinerary = readInteger("GOOGLE_PLACES_TEXT_SEARCH_PER_ITINERARY", 120, 200);
  const textSearchPerUserDay = readInteger(
    "GOOGLE_PLACES_TEXT_SEARCH_PER_USER_DAY",
    development ? 400 : 200,
    5_000,
  );
  const textSearchPerSiteDay = readInteger("GOOGLE_PLACES_TEXT_SEARCH_PER_SITE_DAY", 2_000, 20_000);
  const textSearchPerSiteMonth = readInteger("GOOGLE_PLACES_TEXT_SEARCH_PER_SITE_MONTH", 4_500, 50_000);
  const placeDetailsPerUserDay = readInteger(
    "GOOGLE_PLACES_DETAILS_PER_USER_DAY",
    development ? 80 : 40,
    1_000,
  );
  const placeDetailsPerSiteDay = readInteger("GOOGLE_PLACES_DETAILS_PER_SITE_DAY", 500, 10_000);
  const placeDetailsPerSiteMonth = readInteger("GOOGLE_PLACES_DETAILS_PER_SITE_MONTH", 4_500, 50_000);
  const maxConcurrent = readInteger("GOOGLE_PLACES_MAX_CONCURRENT", 4, 8);
  const requestTimeoutMs = readInteger("GOOGLE_PLACES_REQUEST_TIMEOUT_MS", 8_000, 20_000, 1_000);
  const enrichmentTimeoutMs = readInteger("GOOGLE_PLACES_ENRICHMENT_TIMEOUT_MS", 45_000, 90_000, 1_000);

  if (
    textSearchPerItinerary === null ||
    textSearchPerUserDay === null ||
    textSearchPerSiteDay === null ||
    textSearchPerSiteMonth === null ||
    placeDetailsPerUserDay === null ||
    placeDetailsPerSiteDay === null ||
    placeDetailsPerSiteMonth === null ||
    maxConcurrent === null ||
    requestTimeoutMs === null ||
    enrichmentTimeoutMs === null
  ) {
    return { ok: false, message: invalidMapsSettingsMessage };
  }

  const enabled = enabledFlag !== "false" && serverApiKey !== null;

  return {
    ok: true,
    settings: {
      enabled,
      serverApiKey,
      textSearchPerItinerary,
      textSearchPerUserDay,
      textSearchPerSiteDay,
      textSearchPerSiteMonth,
      placeDetailsPerUserDay,
      placeDetailsPerSiteDay,
      placeDetailsPerSiteMonth,
      maxConcurrent,
      requestTimeoutMs,
      enrichmentTimeoutMs,
      generationBudgetMs: 180_000,
      safetyMarginMs: 10_000,
    },
  };
}

function readServerApiKey() {
  const value = readEnvValue("GOOGLE_MAPS_SERVER_API_KEY");
  if (!value || value.length < 20 || /\s/.test(value)) {
    return null;
  }
  return value;
}

function readInteger(name: string, fallback: number, max: number, min = 1): number | null {
  const raw = readEnvValue(name);
  if (raw === undefined) {
    return fallback;
  }
  if (!/^[1-9]\d*$/.test(raw)) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return null;
  }
  return value;
}

function readEnvValue(name: string) {
  const value = process.env[name];
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("הגדרות המפות זמינות רק בצד השרת.");
  }
}
