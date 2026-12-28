import * as z from "zod";
import type { ItinerarySource } from "@/lib/ai/openai-responses";
import { listedCanonicalSourceUrl } from "@/lib/ai/source-url";
import {
  itineraryActivityCategories,
  type ItineraryActivityCategory,
} from "@/lib/itinerary/activity-categories";
import {
  emptyItineraryPlace,
  isCurrentItineraryPayload,
  isLegacyItineraryPayload,
  type ItineraryPlace,
} from "@/lib/itinerary/normalize-itinerary";
import type { ItineraryRequest } from "@/lib/validators/itinerary-request";

const invalidMessage = "תשובת המסלול אינה תקינה.";
const dateMessage = "מספר הימים או התאריכים אינם תואמים לטיול.";
const conversionMessage = "אין להמיר מטבע בלי שער אמין.";
const timeOrderMessage = "סדר השעות במסלול אינו תקין.";

const conversionKeys = new Set([
  "exchangeRate",
  "rate",
  "amountIls",
  "ilsAmount",
  "convertedAmount",
  "fxRate",
]);

const textField = z.string().trim().min(1).max(2_000);
const optionalTextField = z.union([textField, z.null()]);
const timeField = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const optionalTimeField = z.union([timeField, z.null()]);

const priceSchema = z
  .object({
    kind: z.enum(["found", "estimate"]),
    scope: z.enum(["person", "group"]).nullable(),
    amount: z.number().nullable(),
    currency: z.string().nullable(),
    sourceUrl: z.string().nullable(),
  })
  .strict();

const legacyPartSchema = z
  .object({
    time: textField,
    title: textField,
    description: textField,
    transport: textField,
    tip: textField,
    price: priceSchema,
  })
  .strict();

const legacyDaySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: textField,
    summary: textField,
    morning: legacyPartSchema,
    afternoon: legacyPartSchema,
    evening: legacyPartSchema,
  })
  .strict();

const legacyResponseSchema = z
  .object({
    days: z.array(legacyDaySchema).min(1).max(30),
    tripSummary: textField,
  })
  .strict();

const activitySchema = z
  .object({
    startTime: timeField,
    endTime: optionalTimeField,
    durationMinutes: z.number().int().min(1).max(720).nullable(),
    title: textField,
    originalName: optionalTextField,
    category: z.enum(itineraryActivityCategories).nullable(),
    area: optionalTextField,
    description: textField,
    highlight: optionalTextField,
    whatToDo: optionalTextField,
    transport: optionalTextField,
    tip: optionalTextField,
    sourceUrl: z.string().nullable(),
    price: priceSchema,
  })
  .strict();

const activityListSchema = z.array(activitySchema).max(6);

const currentDaySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: textField,
    summary: textField,
    morning: activityListSchema,
    afternoon: activityListSchema,
    evening: activityListSchema,
  })
  .strict();

const currentResponseSchema = z
  .object({
    schemaVersion: z.literal(2),
    days: z.array(currentDaySchema).min(1).max(30),
    tripSummary: textField,
    tripNotes: optionalTextField,
  })
  .strict();

type ParsedPrice = z.output<typeof priceSchema>;
type ParsedLegacyPart = z.output<typeof legacyPartSchema>;
type ParsedActivity = z.output<typeof activitySchema>;

export type ItineraryPriceScope = "person" | "group";

export type ItineraryPrice =
  | {
      availability: "priced" | "free";
      kind: "found" | "estimate";
      scope: ItineraryPriceScope;
      amount: number;
      currency: string;
      sourceUrl: string | null;
    }
  | {
      availability: "unknown";
      kind: "estimate";
      scope: null;
      amount: null;
      currency: null;
      sourceUrl: null;
    };

export type ItineraryActivity = {
  startTime: string;
  endTime: string | null;
  durationMinutes: number | null;
  title: string;
  originalName: string | null;
  category: ItineraryActivityCategory | null;
  area: string | null;
  description: string;
  highlight: string | null;
  whatToDo: string | null;
  transport: string | null;
  tip: string | null;
  sourceUrl: string | null;
  price: ItineraryPrice;
  place: ItineraryPlace;
};

export type ItineraryPart = ItineraryActivity;

export type ItineraryDay = {
  date: string;
  title: string;
  summary: string;
  morning: ItineraryActivity[];
  afternoon: ItineraryActivity[];
  evening: ItineraryActivity[];
};

export type ValidatedItinerary = {
  schemaVersion: 1 | 2;
  days: ItineraryDay[];
  tripSummary: string;
  tripNotes: string | null;
};

export type ItineraryResponseValidation =
  | { ok: true; itinerary: ValidatedItinerary }
  | { ok: false; message: string };

export function validateItineraryResponse(
  raw: string,
  trip: ItineraryRequest,
  sources: readonly ItinerarySource[],
): ItineraryResponseValidation {
  const parsedJson = parseJson(raw);
  if (!parsedJson.ok) {
    return parsedJson;
  }

  if (isLegacyItineraryPayload(parsedJson.value)) {
    return validateLegacyResponse(parsedJson.value, trip, sources);
  }

  if (isCurrentItineraryPayload(parsedJson.value)) {
    return validateCurrentResponse(parsedJson.value, trip, sources);
  }

  return { ok: false, message: invalidMessage };
}

export function listDayActivities(day: ItineraryDay) {
  return [...day.morning, ...day.afternoon, ...day.evening];
}

function validateLegacyResponse(
  value: unknown,
  trip: ItineraryRequest,
  sources: readonly ItinerarySource[],
): ItineraryResponseValidation {
  const parsed = legacyResponseSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, message: messageForIssues(parsed.error.issues) };
  }

  const dates = matchDates(parsed.data.days.map((day) => day.date), trip);
  if (!dates.ok) {
    return dates;
  }

  const sourceUrls = sourceUrlSet(sources);
  const days: ItineraryDay[] = [];
  for (const day of parsed.data.days) {
    const morning = legacyToActivity(day.morning, sourceUrls);
    const afternoon = legacyToActivity(day.afternoon, sourceUrls);
    const evening = legacyToActivity(day.evening, sourceUrls);
    if (!morning.ok) {
      return morning;
    }
    if (!afternoon.ok) {
      return afternoon;
    }
    if (!evening.ok) {
      return evening;
    }

    days.push({
      date: day.date,
      title: day.title,
      summary: day.summary,
      morning: [morning.activity],
      afternoon: [afternoon.activity],
      evening: [evening.activity],
    });
  }

  return {
    ok: true,
    itinerary: {
      schemaVersion: 1,
      days,
      tripSummary: parsed.data.tripSummary,
      tripNotes: null,
    },
  };
}

function validateCurrentResponse(
  value: unknown,
  trip: ItineraryRequest,
  sources: readonly ItinerarySource[],
): ItineraryResponseValidation {
  const parsed = currentResponseSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, message: messageForIssues(parsed.error.issues) };
  }

  const dates = matchDates(parsed.data.days.map((day) => day.date), trip);
  if (!dates.ok) {
    return dates;
  }

  const sourceUrls = sourceUrlSet(sources);
  const days: ItineraryDay[] = [];
  for (const day of parsed.data.days) {
    const pricedDay = priceCurrentDay(day, sourceUrls);
    if (!pricedDay.ok) {
      return pricedDay;
    }

    const schedule = validateDaySchedule(pricedDay.day);
    if (!schedule.ok) {
      return schedule;
    }

    days.push(pricedDay.day);
  }

  return {
    ok: true,
    itinerary: {
      schemaVersion: 2,
      days,
      tripSummary: parsed.data.tripSummary,
      tripNotes: parsed.data.tripNotes,
    },
  };
}

function priceCurrentDay(
  day: z.output<typeof currentDaySchema>,
  sourceUrls: Set<string>,
): { ok: true; day: ItineraryDay } | { ok: false; message: string } {
  const morning = priceActivities(day.morning, sourceUrls);
  const afternoon = priceActivities(day.afternoon, sourceUrls);
  const evening = priceActivities(day.evening, sourceUrls);
  if (!morning.ok) {
    return morning;
  }
  if (!afternoon.ok) {
    return afternoon;
  }
  if (!evening.ok) {
    return evening;
  }

  const pricedDay: ItineraryDay = {
    date: day.date,
    title: day.title,
    summary: day.summary,
    morning: morning.activities,
    afternoon: afternoon.activities,
    evening: evening.activities,
  };

  if (listDayActivities(pricedDay).length === 0) {
    return { ok: false, message: invalidMessage };
  }

  return { ok: true, day: pricedDay };
}

function priceActivities(
  activities: ParsedActivity[],
  sourceUrls: Set<string>,
): { ok: true; activities: ItineraryActivity[] } | { ok: false; message: string } {
  const priced: ItineraryActivity[] = [];
  for (const activity of activities) {
    const converted = toActivity(activity, sourceUrls);
    if (!converted.ok) {
      return converted;
    }
    priced.push(converted.activity);
  }
  return { ok: true, activities: priced };
}

function toActivity(
  activity: ParsedActivity,
  sourceUrls: Set<string>,
): { ok: true; activity: ItineraryActivity } | { ok: false; message: string } {
  const price = toPrice(activity.price, sourceUrls);
  if (!price.ok) {
    return price;
  }

  return {
    ok: true,
    activity: {
      startTime: activity.startTime,
      endTime: activity.endTime,
      durationMinutes: activity.durationMinutes,
      title: activity.title,
      originalName: activity.originalName,
      category: activity.category,
      area: activity.area,
      description: activity.description,
      highlight: activity.highlight,
      whatToDo: activity.whatToDo,
      transport: activity.transport,
      tip: activity.tip,
      sourceUrl: listedActivitySource(activity.sourceUrl, sourceUrls),
      price: price.price,
      place: emptyItineraryPlace(),
    },
  };
}

function legacyToActivity(
  part: ParsedLegacyPart,
  sourceUrls: Set<string>,
): { ok: true; activity: ItineraryActivity } | { ok: false; message: string } {
  const price = toPrice(part.price, sourceUrls);
  if (!price.ok) {
    return price;
  }

  return {
    ok: true,
    activity: {
      startTime: part.time,
      endTime: null,
      durationMinutes: null,
      title: part.title,
      originalName: null,
      category: null,
      area: null,
      description: part.description,
      highlight: null,
      whatToDo: null,
      transport: part.transport,
      tip: part.tip,
      sourceUrl: price.price.availability === "unknown" ? null : price.price.sourceUrl,
      price: price.price,
      place: emptyItineraryPlace(),
    },
  };
}

function listedActivitySource(value: string | null, sourceUrls: Set<string>) {
  if (!value) {
    return null;
  }
  return listedCanonicalSourceUrl(value, sourceUrls);
}

function validateDaySchedule(
  day: ItineraryDay,
): { ok: true } | { ok: false; message: string } {
  const activities = listDayActivities(day);
  let previousStart = -1;
  let previousEnd: number | null = null;

  for (const activity of activities) {
    const start = minutesOfDay(activity.startTime);
    if (start === null) {
      return { ok: false, message: timeOrderMessage };
    }

    const end = activity.endTime ? minutesOfDay(activity.endTime) : null;
    if (activity.endTime && end === null) {
      return { ok: false, message: timeOrderMessage };
    }
    if (end !== null && end <= start) {
      return { ok: false, message: timeOrderMessage };
    }
    if (start < previousStart) {
      return { ok: false, message: timeOrderMessage };
    }
    if (previousEnd !== null && start < previousEnd) {
      return { ok: false, message: timeOrderMessage };
    }

    previousStart = start;
    previousEnd = end;
  }

  return { ok: true };
}

function minutesOfDay(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

function parseJson(raw: string): { ok: true; value: unknown } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    return { ok: false, message: invalidMessage };
  }

  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    return { ok: false, message: invalidMessage };
  }
}

function matchDates(
  actualDates: string[],
  trip: ItineraryRequest,
): { ok: true } | { ok: false; message: string } {
  const expectedDates = listDates(trip.departureDate, trip.days);
  if (actualDates.join(",") !== expectedDates.join(",")) {
    return { ok: false, message: dateMessage };
  }
  return { ok: true };
}

function sourceUrlSet(sources: readonly ItinerarySource[]) {
  return new Set(sources.map((source) => source.url.trim()));
}

function toPrice(
  price: ParsedPrice,
  sourceUrls: Set<string>,
): { ok: true; price: ItineraryPrice } | { ok: false; message: string } {
  if (isUnknownPrice(price)) {
    return {
      ok: true,
      price: {
        availability: "unknown",
        kind: "estimate",
        scope: null,
        amount: null,
        currency: null,
        sourceUrl: null,
      },
    };
  }

  if (
    price.amount === null ||
    price.scope === null ||
    price.currency === null ||
    !isCurrency(price.currency) ||
    !isAmount(price.amount)
  ) {
    return { ok: false, message: invalidMessage };
  }

  if (price.kind === "found") {
    const listedSourceUrl = price.sourceUrl
      ? listedCanonicalSourceUrl(price.sourceUrl, sourceUrls)
      : null;
    if (!listedSourceUrl) {
      return {
        ok: true,
        price: {
          availability: "unknown",
          kind: "estimate",
          scope: null,
          amount: null,
          currency: null,
          sourceUrl: null,
        },
      };
    }

    return {
      ok: true,
      price: {
        availability: price.amount === 0 ? "free" : "priced",
        kind: "found",
        scope: price.scope,
        amount: price.amount,
        currency: price.currency,
        sourceUrl: listedSourceUrl,
      },
    };
  }

  if (price.sourceUrl !== null) {
    return { ok: false, message: invalidMessage };
  }

  return {
    ok: true,
    price: {
      availability: price.amount === 0 ? "free" : "priced",
      kind: "estimate",
      scope: price.scope,
      amount: price.amount,
      currency: price.currency,
      sourceUrl: null,
    },
  };
}

function isUnknownPrice(price: ParsedPrice) {
  return (
    price.kind === "estimate" &&
    price.amount === null &&
    price.scope === null &&
    price.currency === null &&
    price.sourceUrl === null
  );
}

function isAmount(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 1_000_000 && hasAtMostTwoDecimals(value);
}

function hasAtMostTwoDecimals(value: number) {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

function isCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value);
}

function listDates(start: Date, count: number) {
  const dates: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    dates.push(`${date.getFullYear()}-${month}-${day}`);
  }

  return dates;
}

function messageForIssues(issues: readonly { message?: string; keys?: string[] }[]) {
  if (issues.some((issue) => issue.keys?.some((key) => conversionKeys.has(key)))) {
    return conversionMessage;
  }

  return invalidMessage;
}
