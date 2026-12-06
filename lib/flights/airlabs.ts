import * as z from "zod";
import { readCityCodeCache, writeCityCodeCache } from "@/lib/db/city-code-cache";
import {
  airLabsMonthlyLimit,
  cityCodeCacheTtlMs,
  citySearchLimit,
  citySearchWindowMs,
  isCityCodeCacheEnabled,
  missingCityCacheTtlMs,
} from "@/lib/db/guard-settings";
import { consumeMonthlyAirLabsRequest, consumeRateLimit } from "@/lib/db/rate-limit";

const suggestUrl = "https://airlabs.co/api/v9/suggest";
const minimumQueryLength = 3;
const maximumQueryLength = 30;

const cityRecordSchema = z.object({
  name: z.string().trim().min(1),
  city_code: z.string().trim().regex(/^[A-Za-z]{3}$/),
  country_code: z.string().trim().regex(/^[A-Za-z]{2}$/).optional(),
});

const cityListSchema = z.array(z.unknown());

const suggestListKeys = [
  "cities",
  "cities_by_airports",
  "cities_by_countries",
  "airports",
  "airports_by_cities",
  "airports_by_countries",
  "countries",
] as const;

const suggestPayloadSchema = z
  .object({
    cities: cityListSchema.optional(),
    cities_by_airports: cityListSchema.optional(),
    cities_by_countries: cityListSchema.optional(),
    airports: cityListSchema.optional(),
    airports_by_cities: cityListSchema.optional(),
    airports_by_countries: cityListSchema.optional(),
    countries: cityListSchema.optional(),
  })
  .refine((payload) => suggestListKeys.some((key) => payload[key] !== undefined));

const airLabsErrorSchema = z.object({
  error: z
    .union([
      z.string(),
      z.object({
        code: z.string().optional(),
        message: z.string().optional(),
      }),
    ])
    .nullable()
    .optional(),
});

const wrappedSuggestSchema = z.object({
  response: z.unknown().optional(),
});

export type CityCodeMatch = {
  name: string;
  cityCode: string;
  countryCode: string | null;
};

export type CityCodeSearchResult =
  | { ok: true; city: CityCodeMatch }
  | {
      ok: false;
      code:
        | "invalid_query"
        | "not_found"
        | "multiple"
        | "network"
        | "invalid_response"
        | "rate_limit"
        | "missing_key"
        | "invalid_key";
      message: string;
      cities?: CityCodeMatch[];
    };

const messages = {
  invalidQuery: "שם העיר חייב להכיל בין 3 ל-30 תווים.",
  notFound: "לא נמצאה עיר מתאימה.",
  multiple: "נמצאו כמה ערים מתאימות. יש לבחור עיר אחת.",
  network: "לא הצלחנו להתחבר לשירות הערים.",
  invalidResponse: "התשובה משירות הערים אינה תקינה.",
  rateLimit: "חרגנו ממגבלת הבקשות לשירות הערים. נסו שוב מאוחר יותר.",
  missingKey: "מפתח הגישה לשירות הערים חסר.",
  invalidKey: "מפתח הגישה לשירות הערים אינו תקין.",
} as const;

export async function searchCityCodes(
  cityName: string,
  options?: { rateLimitKey?: string },
): Promise<CityCodeSearchResult> {
  assertServerOnly();

  const query = cityName.trim();
  if (query.length < minimumQueryLength || query.length > maximumQueryLength) {
    return { ok: false, code: "invalid_query", message: messages.invalidQuery };
  }

  const searchLimit = await consumeRateLimit(
    "city-search",
    options?.rateLimitKey ?? "unscoped",
    citySearchLimit,
    citySearchWindowMs,
  );
  if (searchLimit !== "allowed") {
    return { ok: false, code: "rate_limit", message: messages.rateLimit };
  }

  const language = languageCode(query);
  if (isCityCodeCacheEnabled()) {
    const cached = await readCityCodeCache(query, language);
    if (cached) {
      return cached;
    }
  }

  const apiKey = readApiKey();
  if (!apiKey) {
    return { ok: false, code: "missing_key", message: messages.missingKey };
  }

  const monthlyLimit = await consumeMonthlyAirLabsRequest(airLabsMonthlyLimit());
  if (monthlyLimit !== "allowed") {
    return { ok: false, code: "rate_limit", message: messages.rateLimit };
  }

  const url = new URL(suggestUrl);
  url.searchParams.set("q", query);
  url.searchParams.set("lang", language);
  url.searchParams.set("api_key", apiKey);

  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch {
    return { ok: false, code: "network", message: messages.network };
  }

  if (response.status === 429) {
    return { ok: false, code: "rate_limit", message: messages.rateLimit };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, code: "invalid_response", message: messages.invalidResponse };
  }

  const serviceError = readServiceError(body);
  if (serviceError) {
    return remember(serviceError);
  }

  if (!response.ok) {
    return { ok: false, code: "network", message: messages.network };
  }

  const payload = readSuggestPayload(body);
  if (!payload) {
    return { ok: false, code: "invalid_response", message: messages.invalidResponse };
  }

  const cities = uniqueCities(payload);
  if (cities.length === 0) {
    return remember({ ok: false, code: "not_found", message: messages.notFound });
  }

  if (cities.length > 1) {
    return remember({ ok: false, code: "multiple", message: messages.multiple, cities });
  }

  return remember({ ok: true, city: cities[0] });

  async function remember(result: CityCodeSearchResult) {
    const ttl = cacheTtl(result);
    if (ttl !== null && isCityCodeCacheEnabled()) {
      await writeCityCodeCache(query, language, result, ttl);
    }
    return result;
  }
}

function cacheTtl(result: CityCodeSearchResult) {
  if (result.ok) {
    return cityCodeCacheTtlMs;
  }

  if (result.code === "multiple") {
    return cityCodeCacheTtlMs;
  }

  if (result.code === "not_found") {
    return missingCityCacheTtlMs;
  }

  return null;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("City search is available only on the server.");
  }
}

function readApiKey() {
  const value = process.env.AIRLABS_API_KEY;
  if (typeof value !== "string") {
    return null;
  }

  const key = value.trim();
  return key.length > 0 ? key : null;
}

function languageCode(query: string) {
  return /[\u0590-\u05FF]/.test(query) ? "he" : "en";
}

function readServiceError(body: unknown): CityCodeSearchResult | null {
  if (typeof body === "string") {
    return classifyErrorText(body);
  }

  const parsed = airLabsErrorSchema.safeParse(body);
  if (!parsed.success || parsed.data.error == null) {
    return null;
  }

  if (typeof parsed.data.error === "string") {
    return classifyErrorText(parsed.data.error);
  }

  if (parsed.data.error.code) {
    return classifyErrorText(parsed.data.error.code);
  }

  if (parsed.data.error.message) {
    return classifyErrorText(parsed.data.error.message);
  }

  return { ok: false, code: "invalid_response", message: messages.invalidResponse };
}

function classifyErrorText(value: string): CityCodeSearchResult {
  const normalized = value.trim().toLowerCase();

  if (
    normalized.includes("missing") &&
    (normalized.includes("api_key") || normalized.includes("api key"))
  ) {
    return { ok: false, code: "missing_key", message: messages.missingKey };
  }

  if (
    normalized === "unknown_api_key" ||
    normalized === "expired_api_key" ||
    normalized.includes("unknown api_key") ||
    normalized.includes("invalid api_key") ||
    normalized.includes("expired api_key")
  ) {
    return { ok: false, code: "invalid_key", message: messages.invalidKey };
  }

  if (
    normalized === "minute_limit_exceeded" ||
    normalized === "hour_limit_exceeded" ||
    normalized === "month_limit_exceeded" ||
    normalized.includes("limit_exceeded")
  ) {
    return { ok: false, code: "rate_limit", message: messages.rateLimit };
  }

  if (normalized === "not_found") {
    return { ok: false, code: "not_found", message: messages.notFound };
  }

  if (normalized === "wrong_params") {
    return { ok: false, code: "invalid_query", message: messages.invalidQuery };
  }

  return { ok: false, code: "invalid_response", message: messages.invalidResponse };
}

function readSuggestPayload(body: unknown) {
  const wrapped = wrappedSuggestSchema.safeParse(body);
  const source = wrapped.success && wrapped.data.response !== undefined
    ? wrapped.data.response
    : body;
  const parsed = suggestPayloadSchema.safeParse(source);
  return parsed.success ? parsed.data : null;
}

function uniqueCities(payload: z.infer<typeof suggestPayloadSchema>) {
  const seen = new Set<string>();
  const cities: CityCodeMatch[] = [];

  for (const list of [
    payload.cities,
    payload.cities_by_airports,
    payload.cities_by_countries,
  ]) {
    if (!list) {
      continue;
    }

    for (const item of list) {
      const parsed = cityRecordSchema.safeParse(item);
      if (!parsed.success) {
        continue;
      }

      const cityCode = parsed.data.city_code.toUpperCase();
      if (seen.has(cityCode)) {
        continue;
      }

      seen.add(cityCode);
      cities.push({
        name: parsed.data.name,
        cityCode,
        countryCode: parsed.data.country_code?.toUpperCase() ?? null,
      });
    }
  }

  return cities;
}
