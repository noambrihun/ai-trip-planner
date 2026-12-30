export const routeTravelModes = ["WALK", "DRIVE", "TRANSIT"] as const;

export type RouteTravelMode = (typeof routeTravelModes)[number];

export const routeSkus = ["computeRoutes", "placeDetails", "timeZone"] as const;

export type RouteSku = (typeof routeSkus)[number];

export type RouteLegRef = {
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
};

export type RouteErrorCode =
  | "unauthorized"
  | "not_found"
  | "not_verified"
  | "invalid"
  | "missing_end_time"
  | "invalid_departure_time"
  | "transit_window"
  | "timezone_unavailable"
  | "limited"
  | "rate_limited"
  | "duplicate"
  | "no_route"
  | "unavailable"
  | "timeout";

export const routeErrorMessages: Record<RouteErrorCode, string> = {
  unauthorized: "יש להתחבר כדי לחשב מסלול הגעה.",
  not_found: "הטיול או הפעילות לא נמצאו.",
  not_verified: "אפשר לחשב הגעה רק בין מקומות מאומתים.",
  invalid: "אמצעי התחבורה או פרטי הבקשה אינם תקינים.",
  missing_end_time: "חסרה שעת סיום לפעילות, ולכן אי אפשר לחשב תחבורה ציבורית.",
  invalid_departure_time: "שעת היציאה אינה תקינה.",
  transit_window: "מועד הטיול מחוץ לחלון שבו Google מחשב תחבורה ציבורית.",
  timezone_unavailable: "לא ניתן לקבוע את אזור הזמן של נקודת המוצא.",
  limited: "מכסת חישובי ההגעה נוצלה.",
  rate_limited: "נשלחו יותר מדי בקשות בזמן קצר. נסו שוב בעוד כמה דקות.",
  duplicate: "חישוב ההגעה כבר מתבצע.",
  no_route: "לא נמצא מסלול מתאים בין המקומות.",
  unavailable: "חישוב ההגעה אינו זמין כרגע.",
  timeout: "חישוב ההגעה ארך יותר מדי.",
};
