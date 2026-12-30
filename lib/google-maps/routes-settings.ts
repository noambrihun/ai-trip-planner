import * as z from "zod";

export type RoutesSettings = {
  enabled: boolean;
  serverApiKey: string | null;
  computeRoutesPerSiteMonth: number;
  placeDetailsPerSiteMonth: number;
  timeZonePerSiteMonth: number;
  alertWarnPercent: number;
  alertCriticalPercent: number;
  requestTimeoutMs: number;
  maxRetries: number;
  rateWindowMs: number;
  ratePerUser: number;
  ratePerTrip: number;
  ratePerIp: number;
  userDay: number | null;
  tripDay: number | null;
  ipDay: number | null;
  inflightTtlMs: number;
};

export type RoutesSettingsResult =
  | { ok: true; settings: RoutesSettings }
  | { ok: false; message: string };

export const invalidRoutesSettingsMessage = "הגדרות חישוב ההגעה אינן תקינות.";

const optionalEnv = z.preprocess((value) => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}, z.string().optional());

const positiveInt = (fallback: number, max: number, min = 1) =>
  optionalEnv.pipe(
    z
      .string()
      .regex(/^[1-9]\d*$/)
      .transform(Number)
      .refine((value) => Number.isSafeInteger(value) && value >= min && value <= max)
      .optional()
      .default(fallback),
  );

const optionalPositiveInt = (max: number) =>
  optionalEnv.pipe(
    z
      .union([
        z.undefined(),
        z
          .string()
          .regex(/^[1-9]\d*$/)
          .transform(Number)
          .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= max),
      ])
      .transform((value) => value ?? null),
  );

const envSchema = z
  .object({
    GOOGLE_ROUTES_ENABLED: optionalEnv,
    GOOGLE_MAPS_SERVER_API_KEY: optionalEnv,
    GOOGLE_ROUTES_SITE_MONTH: positiveInt(10_000, 100_000),
    GOOGLE_ROUTES_PLACE_DETAILS_SITE_MONTH: positiveInt(10_000, 100_000),
    GOOGLE_ROUTES_TIMEZONE_SITE_MONTH: positiveInt(10_000, 100_000),
    GOOGLE_ROUTES_ALERT_WARN_PERCENT: positiveInt(80, 99),
    GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT: positiveInt(95, 100),
    GOOGLE_ROUTES_REQUEST_TIMEOUT_MS: positiveInt(8_000, 20_000, 1_000),
    GOOGLE_ROUTES_MAX_RETRIES: positiveInt(1, 3),
    GOOGLE_ROUTES_RATE_WINDOW_MS: positiveInt(600_000, 3_600_000, 1_000),
    GOOGLE_ROUTES_RATE_PER_USER: positiveInt(120, 1_000),
    GOOGLE_ROUTES_RATE_PER_TRIP: positiveInt(120, 1_000),
    GOOGLE_ROUTES_RATE_PER_IP: positiveInt(180, 2_000),
    GOOGLE_ROUTES_USER_DAY: optionalPositiveInt(10_000),
    GOOGLE_ROUTES_TRIP_DAY: optionalPositiveInt(10_000),
    GOOGLE_ROUTES_IP_DAY: optionalPositiveInt(20_000),
    GOOGLE_ROUTES_INFLIGHT_TTL_MS: positiveInt(90_000, 300_000, 1_000),
  })
  .refine((value) => value.GOOGLE_ROUTES_ALERT_WARN_PERCENT < value.GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT);

export function readRoutesSettings(): RoutesSettingsResult {
  assertServerOnly();

  const parsed = envSchema.safeParse({
    GOOGLE_ROUTES_ENABLED: process.env.GOOGLE_ROUTES_ENABLED,
    GOOGLE_MAPS_SERVER_API_KEY: process.env.GOOGLE_MAPS_SERVER_API_KEY,
    GOOGLE_ROUTES_SITE_MONTH: process.env.GOOGLE_ROUTES_SITE_MONTH,
    GOOGLE_ROUTES_PLACE_DETAILS_SITE_MONTH: process.env.GOOGLE_ROUTES_PLACE_DETAILS_SITE_MONTH,
    GOOGLE_ROUTES_TIMEZONE_SITE_MONTH: process.env.GOOGLE_ROUTES_TIMEZONE_SITE_MONTH,
    GOOGLE_ROUTES_ALERT_WARN_PERCENT: process.env.GOOGLE_ROUTES_ALERT_WARN_PERCENT,
    GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT: process.env.GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT,
    GOOGLE_ROUTES_REQUEST_TIMEOUT_MS: process.env.GOOGLE_ROUTES_REQUEST_TIMEOUT_MS,
    GOOGLE_ROUTES_MAX_RETRIES: process.env.GOOGLE_ROUTES_MAX_RETRIES,
    GOOGLE_ROUTES_RATE_WINDOW_MS: process.env.GOOGLE_ROUTES_RATE_WINDOW_MS,
    GOOGLE_ROUTES_RATE_PER_USER: process.env.GOOGLE_ROUTES_RATE_PER_USER,
    GOOGLE_ROUTES_RATE_PER_TRIP: process.env.GOOGLE_ROUTES_RATE_PER_TRIP,
    GOOGLE_ROUTES_RATE_PER_IP: process.env.GOOGLE_ROUTES_RATE_PER_IP,
    GOOGLE_ROUTES_USER_DAY: process.env.GOOGLE_ROUTES_USER_DAY,
    GOOGLE_ROUTES_TRIP_DAY: process.env.GOOGLE_ROUTES_TRIP_DAY,
    GOOGLE_ROUTES_IP_DAY: process.env.GOOGLE_ROUTES_IP_DAY,
    GOOGLE_ROUTES_INFLIGHT_TTL_MS: process.env.GOOGLE_ROUTES_INFLIGHT_TTL_MS,
  });

  if (!parsed.success) {
    return { ok: false, message: invalidRoutesSettingsMessage };
  }

  const key = parsed.data.GOOGLE_MAPS_SERVER_API_KEY;
  const serverApiKey = key && key.length >= 20 && !/\s/.test(key) ? key : null;
  const enabled = parsed.data.GOOGLE_ROUTES_ENABLED !== "false" && serverApiKey !== null;
  const minInflightTtlMs =
    parsed.data.GOOGLE_ROUTES_REQUEST_TIMEOUT_MS * (parsed.data.GOOGLE_ROUTES_MAX_RETRIES + 1) * 3 + 5_000;
  const inflightTtlMs = Math.max(parsed.data.GOOGLE_ROUTES_INFLIGHT_TTL_MS, minInflightTtlMs);

  return {
    ok: true,
    settings: {
      enabled,
      serverApiKey,
      computeRoutesPerSiteMonth: parsed.data.GOOGLE_ROUTES_SITE_MONTH,
      placeDetailsPerSiteMonth: parsed.data.GOOGLE_ROUTES_PLACE_DETAILS_SITE_MONTH,
      timeZonePerSiteMonth: parsed.data.GOOGLE_ROUTES_TIMEZONE_SITE_MONTH,
      alertWarnPercent: parsed.data.GOOGLE_ROUTES_ALERT_WARN_PERCENT,
      alertCriticalPercent: parsed.data.GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT,
      requestTimeoutMs: parsed.data.GOOGLE_ROUTES_REQUEST_TIMEOUT_MS,
      maxRetries: parsed.data.GOOGLE_ROUTES_MAX_RETRIES,
      rateWindowMs: parsed.data.GOOGLE_ROUTES_RATE_WINDOW_MS,
      ratePerUser: parsed.data.GOOGLE_ROUTES_RATE_PER_USER,
      ratePerTrip: parsed.data.GOOGLE_ROUTES_RATE_PER_TRIP,
      ratePerIp: parsed.data.GOOGLE_ROUTES_RATE_PER_IP,
      userDay: parsed.data.GOOGLE_ROUTES_USER_DAY,
      tripDay: parsed.data.GOOGLE_ROUTES_TRIP_DAY,
      ipDay: parsed.data.GOOGLE_ROUTES_IP_DAY,
      inflightTtlMs,
    },
  };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("הגדרות חישוב ההגעה זמינות רק בצד השרת.");
  }
}
