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
  schemaVersion: 2,
  tripSummary:
    "יומיים באתונה בקצב רגוע, עם דגש על מוזיאון מרכזי, אוכל מקומי ושיטוט בשכונה. המסלול נשאר באזור אחד בכל יום ומשאיר זמן לארוחות.",
  tripNotes: "הסכומים כאן הם נתוני הדגמה, לא בדיקה מול אתר אמיתי. הטיסה לא נכללת.",
  days: [
    {
      date: "2027-06-01",
      title: "מוזיאון ושכונה",
      summary: "יום שמראה כמה פעילויות בבוקר, לצד סוגי המחיר במסך.",
      morning: [
        activity({
          startTime: "09:30",
          endTime: "11:00",
          durationMinutes: 90,
          title: "ביקור במוזיאון",
          originalName: "Demo Museum",
          category: "museum",
          area: "מרכז העיר",
          description:
            "פתיחה רגועה באולם המרכזי, עם זמן לעצור מול המוצגים המרכזיים לפני שממשיכים לשכונה.",
          highlight: "המוזיאון נותן הקשר קצר להיסטוריה של העיר לפני היציאה לרחוב.",
          whatToDo: "להתחיל באולם המרכזי, ואז לעבור לתצוגה הזמנית אם יש זמן.",
          transport: null,
          tip: "כדאי להגיע סמוך לפתיחה, כשהאולמות שקטים יותר.",
          sourceUrl,
          price: found("person", 15),
        }),
        activity({
          startTime: "11:15",
          endTime: "12:00",
          durationMinutes: 45,
          title: "שיטוט בכיכר הסמוכה",
          originalName: null,
          category: "culture",
          area: "מרכז העיר",
          description: "הליכה קצרה מהמוזיאון אל הכיכר, עם עצירה לקפה לפני ארוחת הצהריים.",
          highlight: null,
          whatToDo: "לשבת בצל בכיכר ולהמשיך ברגל למסעדה.",
          transport: "הליכה של כמה דקות מהמוזיאון.",
          tip: null,
          sourceUrl: null,
          price: unknown(),
        }),
      ],
      afternoon: [
        activity({
          startTime: "13:00",
          endTime: "14:15",
          durationMinutes: 75,
          title: "ארוחת צהריים",
          originalName: null,
          category: "food",
          area: "מרכז העיר",
          description: "מנה פשוטה לשני מטיילים, עם זמן ישיבה בצל אחרי הבוקר במוזיאון.",
          highlight: null,
          whatToDo: "לבחור מנה מקומית ולשמור זמן למנוחה קצרה אחרי האוכל.",
          transport: "הליכה קצרה מהכיכר.",
          tip: "הסכום כאן הוא הדגמה של הערכה, לא תפריט שנבדק.",
          sourceUrl: null,
          price: estimate("group", 48),
        }),
      ],
      evening: [
        activity({
          startTime: "19:00",
          endTime: "20:00",
          durationMinutes: 60,
          title: "טיול רגלי",
          originalName: null,
          category: "culture",
          area: "מרכז העיר",
          description: "סיבוב קצר בשכונה בלי יעד נוסף, אחרי יום במוזיאון.",
          highlight: null,
          whatToDo: "ללכת ברחובות הסמוכים ולחזור בלי לחצות את העיר.",
          transport: "ברגל, בלי תחבורה.",
          tip: null,
          sourceUrl: null,
          price: unknown(),
        }),
      ],
    },
    {
      date: "2027-06-02",
      title: "פעילות בלי עלות",
      summary: "יום שמראה פעילות חינמית לצד מחיר שלא מוצג כשאינו ידוע.",
      morning: [
        activity({
          startTime: "10:00",
          endTime: "11:00",
          durationMinutes: 60,
          title: "גן ציבורי",
          originalName: null,
          category: "nature",
          area: "מרכז העיר",
          description: "שהייה בגן בלי כרטיס כניסה, כפתיחה רגועה ליום החזרה.",
          highlight: null,
          whatToDo: "לשבת בצל ולצאת בזמן בלי להאריך את הבוקר.",
          transport: "הליכה של רבע שעה מהאזור.",
          tip: null,
          sourceUrl,
          price: found("person", 0),
        }),
      ],
      afternoon: [
        activity({
          startTime: "14:00",
          endTime: "14:40",
          durationMinutes: 40,
          title: "נקודת תצפית",
          originalName: null,
          category: "viewpoint",
          area: "מרכז העיר",
          description: "עצירה קצרה בלי תשלום כניסה, לפני היציאה מהעיר.",
          highlight: "התצפית נותנת מבט על הגגות בלי להתרחק מהמרכז.",
          whatToDo: "לעלות, לצלם ולרדת בלי להמשיך לאתר רחוק.",
          transport: "הליכה מהגן.",
          tip: null,
          sourceUrl: null,
          price: estimate("group", 0),
        }),
      ],
      evening: [
        activity({
          startTime: "18:30",
          endTime: "19:00",
          durationMinutes: 30,
          title: "חזרה רגועה",
          originalName: null,
          category: "rest",
          area: "מרכז העיר",
          description: "זמן פנוי קצר לפני סיום היום, בלי נסיעה ארוכה.",
          highlight: null,
          whatToDo: null,
          transport: "תחבורה ציבורית קצרה.",
          tip: null,
          sourceUrl: null,
          price: found("group", 6),
        }),
      ],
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

function activity(input: {
  startTime: string;
  endTime: string | null;
  durationMinutes: number | null;
  title: string;
  originalName: string | null;
  category: "museum" | "culture" | "food" | "nature" | "viewpoint" | "rest";
  area: string | null;
  description: string;
  highlight: string | null;
  whatToDo: string | null;
  transport: string | null;
  tip: string | null;
  sourceUrl: string | null;
  price: ReturnType<typeof found> | ReturnType<typeof estimate> | ReturnType<typeof unknown>;
}) {
  return input;
}
