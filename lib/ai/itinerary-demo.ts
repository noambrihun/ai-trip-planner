import type { ItinerarySource } from "@/lib/ai/openai-responses";
import type { ItineraryRequest } from "@/lib/validators/itinerary-request";
import {
  validateItineraryResponse,
  type ItineraryResponseValidation,
} from "@/lib/validators/itinerary-response";

const sourceUrl = "https://example.com/museum";

export const demoTrip = {
  destination: "אתונה",
  origin: "תל אביב",
  departureDate: new Date(2027, 5, 1),
  returnDate: new Date(2027, 5, 2),
  travelers: 2,
  budget: 4000,
  interests: ["museums", "food"],
  days: 2,
} satisfies ItineraryRequest;

export const demoSources = [
  { url: sourceUrl, title: "מקור לדוגמה" },
] satisfies ItinerarySource[];

const demoResponse = {
  tripSummary: "דוגמה של יומיים. הסכומים לא נבדקו מול אתר אמיתי, והטיסה לא נכללת.",
  days: [
    {
      date: "2027-06-01",
      title: "מוזיאון ושכונה",
      summary: "יום קצר שמראה איך נראים סוגי המחיר במסך.",
      morning: part(
        "09:30",
        "ביקור במוזיאון",
        "התחלה רגועה באולם המרכזי, בלי למהר בין התצוגות.",
        "הליכה של עשר דקות מהכיכר.",
        "כדאי לבדוק שעות פתיחה ביום עצמו.",
        found("person", 15),
      ),
      afternoon: part(
        "13:00",
        "ארוחת צהריים",
        "מנה פשוטה לשני מטיילים, עם זמן ישיבה בצל.",
        "הליכה קצרה מהמוזיאון.",
        "הסכום כאן הוא הדגמה של הערכה, לא תפריט שנבדק.",
        estimate("group", 48),
      ),
      evening: part(
        "19:00",
        "טיול רגלי",
        "סיבוב קצר בשכונה בלי יעד נוסף.",
        "ברגל, בלי תחבורה.",
        "אין כאן סכום, כי המחיר לא ידוע.",
        unknown(),
      ),
    },
    {
      date: "2027-06-02",
      title: "פעילות בלי עלות",
      summary: "יום שמראה פעילות חינמית לצד מחיר לא ידוע.",
      morning: part(
        "10:00",
        "גן ציבורי",
        "שהייה בגן בלי כרטיס כניסה.",
        "הליכה של רבע שעה מהמלון.",
        "סכום אפס כאן הוא פעילות חינמית לדוגמה, לא בדיקה חיה.",
        found("person", 0),
      ),
      afternoon: part(
        "14:00",
        "נקודת תצפית",
        "עצירה קצרה בלי תשלום כניסה.",
        "הליכה מהגן.",
        "גם זו הדגמה של פעילות חינמית, הפעם כהערכה לכל הקבוצה.",
        estimate("group", 0),
      ),
      evening: part(
        "18:30",
        "חזרה רגועה",
        "זמן פנוי לפני סיום היום.",
        "תחבורה ציבורית קצרה.",
        "הסכום מוצג לכל הקבוצה ומסומן כהדגמה.",
        found("group", 6),
      ),
    },
  ],
};

export function demoItineraryJson() {
  return JSON.stringify(demoResponse);
}

export function readDemoItinerary(): ItineraryResponseValidation {
  return validateItineraryResponse(demoItineraryJson(), demoTrip, demoSources);
}

function found(scope: "person" | "group", amount: number) {
  return {
    kind: "found" as const,
    scope,
    amount,
    currency: "EUR",
    sourceUrl,
  };
}

function estimate(scope: "person" | "group", amount: number) {
  return {
    kind: "estimate" as const,
    scope,
    amount,
    currency: "EUR",
    sourceUrl: null,
  };
}

function unknown() {
  return {
    kind: "estimate" as const,
    scope: null,
    amount: null,
    currency: null,
    sourceUrl: null,
  };
}

function part(
  time: string,
  title: string,
  description: string,
  transport: string,
  tip: string,
  price: ReturnType<typeof found> | ReturnType<typeof estimate> | ReturnType<typeof unknown>,
) {
  return { time, title, description, transport, tip, price };
}
