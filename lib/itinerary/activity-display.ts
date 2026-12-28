import {
  parseDisplayLinks,
  uniqueDisplayLinks,
  type DisplayLink,
} from "@/lib/itinerary/display-links";
import type { ItineraryActivity } from "@/lib/validators/itinerary-response";

export function activitySourceLinks(activity: ItineraryActivity): DisplayLink[] {
  const parsed = [
    activity.title,
    activity.description,
    activity.highlight,
    activity.whatToDo,
    activity.transport,
    activity.tip,
  ]
    .filter((value): value is string => Boolean(value))
    .flatMap((value) => parseDisplayLinks(value).links.map((link) => link.href));

  return uniqueDisplayLinks([
    activity.sourceUrl,
    activity.price.availability === "unknown" ? null : activity.price.sourceUrl,
    ...parsed,
  ]);
}

export function activityDisplayText(value: string | null, links: readonly DisplayLink[]) {
  if (!value) {
    return "";
  }
  return parseDisplayLinks(
    value,
    links.map((link) => link.href),
  ).text;
}

export function formatActivityTime(activity: ItineraryActivity) {
  if (activity.endTime) {
    return `${activity.startTime}–${activity.endTime}`;
  }
  return activity.startTime;
}

export function formatActivityDuration(minutes: number | null) {
  if (minutes === null) {
    return null;
  }
  if (minutes < 60) {
    return `כ־${minutes} דקות`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) {
    return hours === 1 ? "כשעה" : `כ־${hours} שעות`;
  }
  return hours === 1 ? `כשעה ו־${rest} דקות` : `כ־${hours} שעות ו־${rest} דקות`;
}

export function shouldShowPrice(activity: ItineraryActivity) {
  return activity.price.availability !== "unknown";
}
