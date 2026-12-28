import type { ItinerarySource } from "../lib/ai/openai-responses.ts";
import type { ItineraryRequest } from "../lib/validators/itinerary-request.ts";
import {
  listDayActivities,
  validateItineraryResponse,
} from "../lib/validators/itinerary-response.ts";

const sourceUrl = "https://example.com/museum";
const sources: ItinerarySource[] = [{ url: sourceUrl, title: "מוזיאון" }];
const trip: ItineraryRequest = {
  destination: "אתונה",
  origin: "תל אביב",
  departureDate: new Date(2027, 5, 1),
  returnDate: new Date(2027, 5, 2),
  travelers: 2,
  budget: 4000,
  interests: ["museums"],
  days: 2,
};

function price(input: {
  kind: "found" | "estimate";
  scope: "person" | "group" | null;
  amount: number | null;
  currency: string | null;
  sourceUrl: string | null;
}) {
  return input;
}

function unknownPrice() {
  return price({
    kind: "estimate",
    scope: null,
    amount: null,
    currency: null,
    sourceUrl: null,
  });
}

function legacyPart(priceValue: ReturnType<typeof price>, title = "פעילות") {
  return {
    time: "09:00",
    title,
    description: "הסבר קצר על הפעילות.",
    transport: "הליכה רגלית.",
    tip: "כדאי להגיע מוקדם.",
    price: priceValue,
  };
}

function legacyDay(date: string, morningPrice: ReturnType<typeof price>) {
  return {
    date,
    title: "יום בעיר",
    summary: "יום רגוע עם פעילות אחת בכל חלק.",
    morning: legacyPart(morningPrice, "בוקר"),
    afternoon: legacyPart(
      price({
        kind: "estimate",
        scope: "group",
        amount: 40,
        currency: "EUR",
        sourceUrl: null,
      }),
      "צהריים",
    ),
    evening: legacyPart(unknownPrice(), "ערב"),
  };
}

function activity(input: {
  startTime: string;
  endTime?: string | null;
  title?: string;
  sourceUrl?: string | null;
  priceValue?: ReturnType<typeof price>;
}) {
  return {
    startTime: input.startTime,
    endTime: input.endTime ?? null,
    durationMinutes: 60,
    title: input.title ?? "פעילות",
    originalName: "Demo Place",
    category: "museum" as const,
    area: "מרכז העיר",
    description: "תיאור ממוקד של הפעילות ושל מה עושים במקום.",
    highlight: "המקום מתאים לפתיחת היום.",
    whatToDo: "להיכנס, לעבור בין האולמות ולצאת בזמן.",
    transport: null,
    tip: null,
    sourceUrl: input.sourceUrl ?? null,
    price: input.priceValue ?? unknownPrice(),
  };
}

function currentDay(
  date: string,
  morningPrice: ReturnType<typeof price>,
  morningActivities = [
    activity({
      startTime: "09:00",
      endTime: "10:30",
      title: "בוקר",
      sourceUrl,
      priceValue: morningPrice,
    }),
    activity({
      startTime: "10:45",
      endTime: "11:30",
      title: "המשך בוקר",
    }),
  ],
  afternoonActivities = [
    activity({
      startTime: "13:00",
      endTime: "14:00",
      title: "צהריים",
      priceValue: price({
        kind: "estimate",
        scope: "group",
        amount: 40,
        currency: "EUR",
        sourceUrl: null,
      }),
    }),
  ],
  eveningActivities = [
    activity({
      startTime: "19:00",
      endTime: "20:00",
      title: "ערב",
    }),
  ],
) {
  return {
    date,
    title: "יום בעיר",
    summary: "יום עם כמה פעילויות בבוקר.",
    morning: morningActivities,
    afternoon: afternoonActivities,
    evening: eveningActivities,
  };
}

function datesFor(days: number) {
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(2027, 5, 1 + index);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  });
}

function tripFor(days: number, extras: Partial<ItineraryRequest> = {}): ItineraryRequest {
  const departureDate = new Date(2027, 5, 1);
  const returnDate = new Date(2027, 5, days);
  return {
    destination: "פריז",
    origin: "תל אביב",
    departureDate,
    returnDate,
    travelers: 2,
    budget: 4000,
    interests: ["museums", "food"],
    days,
    ...extras,
  };
}

function currentResponse(
  days = [
    currentDay(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl,
      }),
    ),
    currentDay(
      "2027-06-02",
      price({
        kind: "found",
        scope: "person",
        amount: 0,
        currency: "EUR",
        sourceUrl,
      }),
    ),
  ],
) {
  return JSON.stringify({
    schemaVersion: 2,
    days,
    tripSummary: "מסלול קצר בלי טיסות.",
    tripNotes: null,
  });
}

function legacyResponse(days = [
  legacyDay(
    "2027-06-01",
    price({
      kind: "found",
      scope: "person",
      amount: 12,
      currency: "EUR",
      sourceUrl,
    }),
  ),
  legacyDay(
    "2027-06-02",
    price({
      kind: "found",
      scope: "person",
      amount: 0,
      currency: "EUR",
      sourceUrl,
    }),
  ),
]) {
  return JSON.stringify({
    days,
    tripSummary: "מסלול קצר בלי טיסות.",
  });
}

const valid = validateItineraryResponse(currentResponse(), trip, sources);
const legacy = validateItineraryResponse(legacyResponse(), trip, sources);
const broken = validateItineraryResponse("{לא JSON", trip, sources);
const missingDay = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const wrongDate = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-03",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const missingPart = validateItineraryResponse(
  JSON.stringify({
    schemaVersion: 2,
    days: [
      {
        ...currentDay(
          "2027-06-01",
          price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
        ),
        evening: undefined,
      },
      currentDay(
        "2027-06-02",
        price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
      ),
    ],
    tripSummary: "מסלול קצר בלי טיסות.",
    tripNotes: null,
  }),
  trip,
  sources,
);
const foreignSource = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: "https://example.com/other",
      }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const utmSource = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: `${sourceUrl}?utm_source=openai`,
      }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  [{ url: `${sourceUrl}?utm_source=openai`, title: "מוזיאון" }],
);
const trailingSlashSource = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: `${sourceUrl}/`,
      }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const estimateWithUrl = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({
        kind: "estimate",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl,
      }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const amountWithoutScope = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({
        kind: "estimate",
        scope: null,
        amount: 0,
        currency: "EUR",
        sourceUrl: null,
      }),
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const converted = validateItineraryResponse(
  JSON.stringify({
    schemaVersion: 2,
    days: [
      currentDay(
        "2027-06-01",
        price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
      ),
      currentDay(
        "2027-06-02",
        price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
      ),
    ],
    tripSummary: "מסלול קצר בלי טיסות.",
    tripNotes: null,
    exchangeRate: 4,
  }),
  trip,
  sources,
);
const overlap = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
      [
        activity({ startTime: "09:00", endTime: "11:00", title: "בוקר" }),
        activity({ startTime: "10:30", endTime: "12:00", title: "חפיפה" }),
      ],
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const foreignActivitySource = validateItineraryResponse(
  currentResponse([
    currentDay(
      "2027-06-01",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
      [
        activity({
          startTime: "09:00",
          endTime: "10:30",
          title: "בוקר",
          sourceUrl: "https://example.com/other",
          priceValue: price({
            kind: "found",
            scope: "person",
            amount: 12,
            currency: "EUR",
            sourceUrl,
          }),
        }),
      ],
    ),
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const emptyDay = validateItineraryResponse(
  currentResponse([
    {
      date: "2027-06-01",
      title: "יום ריק",
      summary: "אין פעילויות.",
      morning: [],
      afternoon: [],
      evening: [],
    },
    currentDay(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const inventedPlace = validateItineraryResponse(
  JSON.stringify({
    schemaVersion: 2,
    days: [
      {
        ...currentDay(
          "2027-06-01",
          price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
        ),
        morning: [
          {
            ...activity({ startTime: "09:00", endTime: "10:00", title: "בוקר" }),
            latitude: 48.86,
            longitude: 2.33,
          },
        ],
      },
      currentDay(
        "2027-06-02",
        price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
      ),
    ],
    tripSummary: "מסלול קצר בלי טיסות.",
    tripNotes: null,
  }),
  trip,
  sources,
);

function lengthCase(days: number, extras: Partial<ItineraryRequest> = {}) {
  const request = tripFor(days, extras);
  const payload = JSON.stringify({
    schemaVersion: 2,
    days: datesFor(days).map((date, index) =>
      currentDay(
        date,
        price({
          kind: "found",
          scope: extras.travelers === 1 ? "person" : "group",
          amount: extras.budget === 1500 ? 8 : 20,
          currency: "EUR",
          sourceUrl,
        }),
        index === 0
          ? [activity({ startTime: "16:00", endTime: "18:00", title: "הגעה" })]
          : index === days - 1
            ? [activity({ startTime: "09:30", endTime: "11:00", title: "חזרה" })]
            : undefined,
        index === 0 || index === days - 1 ? [] : undefined,
        index === 0
          ? [activity({ startTime: "19:30", endTime: "20:30", title: "ערב הגעה" })]
          : index === days - 1
            ? []
            : undefined,
      ),
    ),
    tripSummary: "מסלול בדיקה לפי אורך הטיול.",
    tripNotes: extras.budget === 1500 ? "התקציב נמוך, בלי הבטחת עמידה." : null,
  });
  return validateItineraryResponse(payload, request, sources);
}

const threeDays = lengthCase(3, { travelers: 1, budget: 1500, interests: ["food"] });
const sevenDays = lengthCase(7, { travelers: 2, budget: 8000, interests: ["culture", "food"] });
const fourteenDays = lengthCase(14, {
  travelers: 4,
  budget: 12000,
  interests: ["family", "museums"],
});

const freePrice = valid.ok ? valid.itinerary.days[1]?.morning[0]?.price : null;
const unknownPriceResult = valid.ok ? valid.itinerary.days[1]?.evening[0]?.price : null;
const groupPrice = valid.ok ? valid.itinerary.days[0]?.afternoon[0]?.price : null;
const foreignPrice = foreignSource.ok ? foreignSource.itinerary.days[0]?.morning[0]?.price : null;
const utmPrice = utmSource.ok ? utmSource.itinerary.days[0]?.morning[0]?.price : null;
const trailingPrice = trailingSlashSource.ok
  ? trailingSlashSource.itinerary.days[0]?.morning[0]?.price
  : null;
const firstActivity = valid.ok ? valid.itinerary.days[0]?.morning[0] : null;
const legacyMorning = legacy.ok ? legacy.itinerary.days[0]?.morning : null;

const report = {
  valid:
    valid.ok &&
    valid.itinerary.schemaVersion === 2 &&
    valid.itinerary.days.length === 2 &&
    valid.itinerary.days[0]?.morning.length === 2 &&
    valid.itinerary.days[0]?.morning[0]?.price.availability === "priced" &&
    valid.itinerary.days[0]?.morning[0]?.price.scope === "person" &&
    groupPrice?.availability === "priced" &&
    groupPrice.scope === "group" &&
    groupPrice.kind === "estimate",
  mapFieldsEmpty:
    firstActivity?.place.placeId === null &&
    firstActivity.place.latitude === null &&
    firstActivity.place.longitude === null &&
    firstActivity.place.address === null &&
    firstActivity.place.travelMode === null,
  freeIsNotUnknown:
    freePrice?.availability === "free" &&
    freePrice.amount === 0 &&
    freePrice.scope === "person" &&
    unknownPriceResult?.availability === "unknown" &&
    unknownPriceResult.amount === null &&
    unknownPriceResult.scope === null,
  legacyCompatible:
    legacy.ok &&
    legacy.itinerary.schemaVersion === 1 &&
    legacyMorning?.length === 1 &&
    legacyMorning[0]?.startTime === "09:00" &&
    legacyMorning[0]?.title === "בוקר" &&
    legacy.itinerary.days[0]?.afternoon.length === 1 &&
    legacy.itinerary.tripNotes === null &&
    legacyMorning[0]?.place.placeId === null,
  brokenRejected: !broken.ok,
  missingDayRejected: !missingDay.ok && missingDay.message.includes("ימים"),
  wrongDateRejected: !wrongDate.ok && wrongDate.message.includes("תאריכים"),
  missingPartRejected: !missingPart.ok,
  foreignSourceUnknown:
    foreignSource.ok &&
    foreignPrice?.availability === "unknown" &&
    foreignPrice.amount === null &&
    foreignPrice.sourceUrl === null &&
    foreignSource.itinerary.days[1]?.morning[0]?.price.availability === "free",
  utmSourceMatched:
    utmSource.ok &&
    utmPrice?.availability === "priced" &&
    utmPrice.kind === "found" &&
    utmPrice.sourceUrl === sourceUrl,
  trailingSlashMatched:
    trailingSlashSource.ok &&
    trailingPrice?.availability === "priced" &&
    trailingPrice.kind === "found" &&
    trailingPrice.sourceUrl === sourceUrl,
  estimateWithUrlRejected: !estimateWithUrl.ok,
  amountWithoutScopeRejected: !amountWithoutScope.ok,
  conversionRejected: !converted.ok && converted.message.includes("שער"),
  overlapRejected: !overlap.ok,
  foreignActivitySourceCleared:
    foreignActivitySource.ok &&
    foreignActivitySource.itinerary.days[0]?.morning[0]?.sourceUrl === null,
  emptyDayRejected: !emptyDay.ok,
  inventedCoordinatesRejected: !inventedPlace.ok,
  threeDaySoloBudget:
    threeDays.ok &&
    threeDays.itinerary.days.length === 3 &&
    listDayActivities(threeDays.itinerary.days[0]!).length === 2 &&
    threeDays.itinerary.tripNotes !== null,
  sevenDayCouple:
    sevenDays.ok &&
    sevenDays.itinerary.days.length === 7 &&
    sevenDays.itinerary.days[3]?.morning.length === 2,
  fourteenDayFamily:
    fourteenDays.ok &&
    fourteenDays.itinerary.days.length === 14 &&
    fourteenDays.itinerary.days[13]?.morning[0]?.title === "חזרה",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
