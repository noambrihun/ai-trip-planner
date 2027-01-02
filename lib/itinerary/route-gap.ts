import { resolveLocalDeparture, type LocalDepartureActivity } from "@/lib/itinerary/transit-departure";

export const routeSafetyBufferMinutes = 10;

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export type RouteGapResult =
  | { ok: true; gapMinutes: number; originEndTime: string }
  | { ok: false; code: "missing_schedule" };

export function minutesOfDay(value: string) {
  if (!timePattern.test(value)) {
    return null;
  }
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function durationSecondsToMinutes(durationSeconds: number) {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
    return null;
  }
  if (durationSeconds < 60) {
    return 1;
  }
  return Math.max(1, Math.round(durationSeconds / 60));
}

export function readRouteGap(
  date: string,
  origin: LocalDepartureActivity,
  destinationStartTime: string,
): RouteGapResult {
  const departure = resolveLocalDeparture(date, origin);
  const destinationStart = minutesOfDay(destinationStartTime);
  if (!departure.ok || destinationStart === null) {
    return { ok: false, code: "missing_schedule" };
  }

  const originEnd = minutesOfDay(departure.time);
  if (originEnd === null) {
    return { ok: false, code: "missing_schedule" };
  }

  const gapMinutes = destinationStart - originEnd;
  if (gapMinutes <= 0) {
    return { ok: false, code: "missing_schedule" };
  }

  return { ok: true, gapMinutes, originEndTime: departure.time };
}

export function routeFitsSchedule(durationSeconds: number, gapMinutes: number) {
  const durationMinutes = durationSecondsToMinutes(durationSeconds);
  if (durationMinutes === null) {
    return false;
  }
  return durationMinutes + routeSafetyBufferMinutes <= gapMinutes;
}
