import { formatActivityTime } from "@/lib/itinerary/activity-display";
import { flattenItineraryDay, isVerifiedRouteActivity } from "@/lib/itinerary/route-legs";
import type { ItineraryDay } from "@/lib/validators/itinerary-response";

export type MapPlaceCandidate = {
  visitNumber: number;
  title: string;
  originalName: string | null;
  area: string | null;
  timeLabel: string;
  placeId: string | null;
  verified: boolean;
};

export type MapPlaceMarker = {
  visitNumber: number;
  title: string;
  timeLabel: string;
  placeId: string;
  latitude: number;
  longitude: number;
};

export type MapDayPlaces = {
  date: string;
  markers: MapPlaceMarker[];
  activities: MapPlaceCandidate[];
  missingCount: number;
  totalCount: number;
};

export function listDayMapCandidates(day: ItineraryDay): MapPlaceCandidate[] {
  return flattenItineraryDay(day).map((item, index) => ({
    visitNumber: index + 1,
    title: item.activity.title,
    originalName: item.activity.originalName,
    area: item.activity.area,
    timeLabel: formatActivityTime(item.activity),
    placeId: item.activity.place.placeId,
    verified: isVerifiedRouteActivity(item.activity),
  }));
}

export function missingMapPlacesMessage(missingCount: number, totalCount: number) {
  if (missingCount <= 0 || totalCount <= 0) {
    return null;
  }
  if (missingCount === totalCount) {
    return "אין אטרקציות מאומתות עם מיקום להצגה במפה ביום זה.";
  }
  return `חלק מהאטרקציות אינן זמינות במפה. מוצגות ${totalCount - missingCount} מתוך ${totalCount}.`;
}

export function mapZoomForMarkerCount(count: number) {
  return count <= 1 ? 15 : null;
}
