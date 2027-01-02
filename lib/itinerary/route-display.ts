import { routeErrorMessages, type RouteTravelMode } from "@/lib/google-maps/route-types";
import {
  isDefinitelyOutsideTransitWindow,
  resolveLocalDeparture,
  type LocalDepartureActivity,
} from "@/lib/itinerary/transit-departure";

export const routeTravelModeLabels: Record<RouteTravelMode, string> = {
  WALK: "הליכה",
  DRIVE: "מונית / רכב",
  TRANSIT: "תחבורה ציבורית",
};

export const driveTimeDisclaimer = "זמן הנסיעה אינו כולל המתנה למונית או מחיר נסיעה.";
export const missingScheduleRecommendMessage = "אין מספיק נתוני זמן כדי להמליץ על אמצעי תחבורה.";

export type TransitButtonState =
  | { enabled: true }
  | { enabled: false; message: string };

export function formatRouteDuration(durationSeconds: number) {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
    return null;
  }
  if (durationSeconds < 60) {
    return "פחות מדקה";
  }

  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  if (minutes < 60) {
    return minutes === 1 ? "דקה" : `${minutes} דקות`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) {
    return hours === 1 ? "שעה" : `${hours} שעות`;
  }
  return hours === 1 ? `שעה ו־${rest} דקות` : `${hours} שעות ו־${rest} דקות`;
}

export function formatRouteDistance(distanceMeters: number) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return null;
  }
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} מטר`;
  }

  const kilometers = distanceMeters / 1000;
  const rounded = Math.round(kilometers * 10) / 10;
  const label = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${label} ק"מ`;
}

export function formatRouteResultLine(
  travelMode: RouteTravelMode,
  durationSeconds: number,
  distanceMeters: number,
) {
  const duration = formatRouteDuration(durationSeconds);
  const distance = formatRouteDistance(distanceMeters);
  if (!duration || !distance) {
    return null;
  }

  return `${routeTravelModeLabels[travelMode]} | ${duration} | ${distance}`;
}

export function formatLateArrivalWarning(durationMinutes: number, gapMinutes: number) {
  return `זמן ההגעה המשוער הוא ${durationMinutes} דקות, אך נותרו רק ${gapMinutes} דקות עד הפעילות הבאה. קיים סיכון לאיחור.`;
}

export function readTransitButtonState(
  date: string,
  activity: LocalDepartureActivity,
  now: Date,
): TransitButtonState {
  const departure = resolveLocalDeparture(date, activity);
  if (!departure.ok) {
    return { enabled: false, message: routeErrorMessages[departure.code] };
  }
  if (isDefinitelyOutsideTransitWindow(departure.date, departure.time, now)) {
    return { enabled: false, message: routeErrorMessages.transit_window };
  }
  return { enabled: true };
}
