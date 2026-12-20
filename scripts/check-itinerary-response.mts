import type { ItinerarySource } from "../lib/ai/openai-responses.ts";
import type { ItineraryRequest } from "../lib/validators/itinerary-request.ts";
import { validateItineraryResponse } from "../lib/validators/itinerary-response.ts";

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

function part(priceValue: ReturnType<typeof price>, title = "פעילות") {
  return {
    time: "09:00",
    title,
    description: "הסבר קצר על הפעילות.",
    transport: "הליכה רגלית.",
    tip: "כדאי להגיע מוקדם.",
    price: priceValue,
  };
}

function day(date: string, morningPrice: ReturnType<typeof price>) {
  return {
    date,
    title: "יום בעיר",
    summary: "יום רגוע עם פעילות אחת בכל חלק.",
    morning: part(morningPrice, "בוקר"),
    afternoon: part(
      price({
        kind: "estimate",
        scope: "group",
        amount: 40,
        currency: "EUR",
        sourceUrl: null,
      }),
      "צהריים",
    ),
    evening: part(
      price({
        kind: "estimate",
        scope: null,
        amount: null,
        currency: null,
        sourceUrl: null,
      }),
      "ערב",
    ),
  };
}

function response(days = [
  day(
    "2027-06-01",
    price({
      kind: "found",
      scope: "person",
      amount: 12,
      currency: "EUR",
      sourceUrl,
    }),
  ),
  day(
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

const valid = validateItineraryResponse(response(), trip, sources);
const broken = validateItineraryResponse("{לא JSON", trip, sources);
const missingDay = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const wrongDate = validateItineraryResponse(
  response([
    day(
      "2027-06-03",
      price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const missingPart = validateItineraryResponse(
  JSON.stringify({
    days: [
      {
        ...day(
          "2027-06-01",
          price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
        ),
        evening: undefined,
      },
      day(
        "2027-06-02",
        price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
      ),
    ],
    tripSummary: "מסלול קצר בלי טיסות.",
  }),
  trip,
  sources,
);
const foreignSource = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: "https://example.com/other",
      }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const utmSource = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: `${sourceUrl}?utm_source=openai`,
      }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  [{ url: `${sourceUrl}?utm_source=openai`, title: "מוזיאון" }],
);
const trailingSlashSource = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({
        kind: "found",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl: `${sourceUrl}/`,
      }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const estimateWithUrl = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({
        kind: "estimate",
        scope: "person",
        amount: 12,
        currency: "EUR",
        sourceUrl,
      }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const amountWithoutScope = validateItineraryResponse(
  response([
    day(
      "2027-06-01",
      price({
        kind: "estimate",
        scope: null,
        amount: 0,
        currency: "EUR",
        sourceUrl: null,
      }),
    ),
    day(
      "2027-06-02",
      price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
    ),
  ]),
  trip,
  sources,
);
const converted = validateItineraryResponse(
  JSON.stringify({
    days: [
      day(
        "2027-06-01",
        price({ kind: "found", scope: "person", amount: 12, currency: "EUR", sourceUrl }),
      ),
      day(
        "2027-06-02",
        price({ kind: "found", scope: "person", amount: 0, currency: "EUR", sourceUrl }),
      ),
    ],
    tripSummary: "מסלול קצר בלי טיסות.",
    exchangeRate: 4,
  }),
  trip,
  sources,
);

const freePrice = valid.ok ? valid.itinerary.days[1]?.morning.price : null;
const unknownPrice = valid.ok ? valid.itinerary.days[1]?.evening.price : null;
const groupPrice = valid.ok ? valid.itinerary.days[0]?.afternoon.price : null;
const foreignPrice = foreignSource.ok ? foreignSource.itinerary.days[0]?.morning.price : null;
const utmPrice = utmSource.ok ? utmSource.itinerary.days[0]?.morning.price : null;
const trailingPrice = trailingSlashSource.ok
  ? trailingSlashSource.itinerary.days[0]?.morning.price
  : null;

const report = {
  valid:
    valid.ok &&
    valid.itinerary.days.length === 2 &&
    valid.itinerary.days[0]?.morning.price.availability === "priced" &&
    valid.itinerary.days[0]?.morning.price.scope === "person" &&
    groupPrice?.availability === "priced" &&
    groupPrice.scope === "group" &&
    groupPrice.kind === "estimate",
  freeIsNotUnknown:
    freePrice?.availability === "free" &&
    freePrice.amount === 0 &&
    freePrice.scope === "person" &&
    unknownPrice?.availability === "unknown" &&
    unknownPrice.amount === null &&
    unknownPrice.scope === null,
  brokenRejected: !broken.ok,
  missingDayRejected: !missingDay.ok && missingDay.message.includes("ימים"),
  wrongDateRejected: !wrongDate.ok && wrongDate.message.includes("תאריכים"),
  missingPartRejected: !missingPart.ok,
  foreignSourceUnknown:
    foreignSource.ok &&
    foreignPrice?.availability === "unknown" &&
    foreignPrice.amount === null &&
    foreignPrice.sourceUrl === null &&
    foreignSource.itinerary.days[1]?.morning.price.availability === "free",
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
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
