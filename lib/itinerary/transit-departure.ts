import type { ItineraryActivity } from "@/lib/validators/itinerary-response";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const transitWindowSlackMs = 14 * 60 * 60 * 1000;

export type LocalDepartureActivity = Pick<ItineraryActivity, "startTime" | "endTime" | "durationMinutes">;

export type LocalDepartureResult =
  | { ok: true; date: string; time: string }
  | { ok: false; code: "missing_end_time" | "invalid_departure_time" };

export function resolveLocalDeparture(date: string, activity: LocalDepartureActivity): LocalDepartureResult {
  if (!datePattern.test(date) || !timePattern.test(activity.startTime)) {
    return { ok: false, code: "invalid_departure_time" };
  }

  if (activity.endTime) {
    if (!timePattern.test(activity.endTime) || activity.endTime <= activity.startTime) {
      return { ok: false, code: "invalid_departure_time" };
    }
    return { ok: true, date, time: activity.endTime };
  }

  if (activity.durationMinutes && activity.durationMinutes > 0) {
    const end = addMinutes(activity.startTime, activity.durationMinutes);
    if (!end) {
      return { ok: false, code: "invalid_departure_time" };
    }
    return { ok: true, date, time: end };
  }

  return { ok: false, code: "missing_end_time" };
}

export function localDateTimeToUtcIso(date: string, time: string, timeZone: string) {
  if (!datePattern.test(date) || !timePattern.test(time) || !isTimeZone(timeZone)) {
    return null;
  }

  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(utc), timeZone);
    if (!parts) {
      return null;
    }
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
    const wanted = Date.UTC(year, month - 1, day, hour, minute, 0);
    const delta = wanted - asUtc;
    if (delta === 0) {
      return new Date(utc).toISOString().replace(/\.\d{3}Z$/, "Z");
    }
    utc += delta;
  }

  return null;
}

export function isWithinTransitWindow(departureUtcIso: string, now: Date) {
  const departure = Date.parse(departureUtcIso);
  if (!Number.isFinite(departure)) {
    return false;
  }
  const min = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const max = now.getTime() + 100 * 24 * 60 * 60 * 1000;
  return departure >= min && departure <= max;
}

export function isDefinitelyOutsideTransitWindow(date: string, time: string, now: Date) {
  if (!datePattern.test(date) || !timePattern.test(time)) {
    return false;
  }

  const localAsUtc = Date.parse(`${date}T${time}:00.000Z`);
  if (!Number.isFinite(localAsUtc)) {
    return false;
  }

  const min = now.getTime() - 7 * 24 * 60 * 60 * 1000 - transitWindowSlackMs;
  const max = now.getTime() + 100 * 24 * 60 * 60 * 1000 + transitWindowSlackMs;
  return localAsUtc < min || localAsUtc > max;
}

function addMinutes(time: string, minutes: number) {
  const [hour, minute] = time.split(":").map(Number);
  const total = hour * 60 + minute + minutes;
  if (total >= 24 * 60) {
    return null;
  }
  const nextHour = Math.floor(total / 60);
  const nextMinute = total % 60;
  return `${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`;
}

function zonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const values = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);
  const hour = Number(values.hour);
  const minute = Number(values.minute);
  if (![year, month, day, hour, minute].every((value) => Number.isFinite(value))) {
    return null;
  }
  return { year, month, day, hour, minute };
}

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
