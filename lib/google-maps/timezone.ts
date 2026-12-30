import * as z from "zod";
import { requestGoogleJson, type MapsFetch } from "@/lib/google-maps/maps-http";
import { readRoutesSettings } from "@/lib/google-maps/routes-settings";

const timezoneSchema = z
  .object({
    status: z.string(),
    timeZoneId: z.string().trim().min(1).optional(),
  })
  .passthrough();

export type TimeZoneResult =
  | { ok: true; timeZoneId: string }
  | { ok: false; retryable: boolean; timedOut: boolean };

export async function fetchTimeZoneId(
  input: { latitude: number; longitude: number; timestampSeconds: number },
  options?: { fetch?: MapsFetch; timeoutMs?: number },
): Promise<TimeZoneResult> {
  assertServerOnly();
  const settings = readRoutesSettings();
  if (!settings.ok || !settings.settings.enabled || !settings.settings.serverApiKey) {
    return { ok: false, retryable: false, timedOut: false };
  }

  const url = new URL("https://maps.googleapis.com/maps/api/timezone/json");
  url.searchParams.set("location", `${input.latitude},${input.longitude}`);
  url.searchParams.set("timestamp", String(input.timestampSeconds));
  url.searchParams.set("key", settings.settings.serverApiKey);

  const response = await requestGoogleJson(url.toString(), {
    fetch: options?.fetch,
    timeoutMs: options?.timeoutMs ?? settings.settings.requestTimeoutMs,
  });
  if (!response.ok) {
    return { ok: false, retryable: response.retryable, timedOut: response.timedOut };
  }

  const parsed = timezoneSchema.safeParse(response.json);
  if (!parsed.success || parsed.data.status !== "OK" || !parsed.data.timeZoneId) {
    return { ok: false, retryable: false, timedOut: false };
  }

  return { ok: true, timeZoneId: parsed.data.timeZoneId };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("שירות אזור הזמן זמין רק בצד השרת.");
  }
}
