import * as z from "zod";
import type { ItinerarySource } from "@/lib/ai/openai-responses";
import type { ItineraryRequest } from "@/lib/validators/itinerary-request";

const invalidMessage = "תשובת המסלול אינה תקינה.";
const dateMessage = "מספר הימים או התאריכים אינם תואמים לטיול.";
const sourceMessage = "לא ניתן לאמת מחיר בלי מקור שהשירות החזיר.";
const conversionMessage = "אין להמיר מטבע בלי שער אמין.";

const conversionKeys = new Set([
  "exchangeRate",
  "rate",
  "amountIls",
  "ilsAmount",
  "convertedAmount",
  "fxRate",
]);

const textField = z.string().trim().min(1).max(2_000);
const priceSchema = z
  .object({
    kind: z.enum(["found", "estimate"]),
    scope: z.enum(["person", "group"]).nullable(),
    amount: z.number().nullable(),
    currency: z.string().nullable(),
    sourceUrl: z.string().nullable(),
  })
  .strict();

const partSchema = z
  .object({
    time: textField,
    title: textField,
    description: textField,
    transport: textField,
    tip: textField,
    price: priceSchema,
  })
  .strict();

const daySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: textField,
    summary: textField,
    morning: partSchema,
    afternoon: partSchema,
    evening: partSchema,
  })
  .strict();

const responseSchema = z
  .object({
    days: z.array(daySchema).min(1).max(30),
    tripSummary: textField,
  })
  .strict();

type ParsedResponse = z.output<typeof responseSchema>;
type ParsedPrice = z.output<typeof priceSchema>;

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

export type ItineraryPart = {
  time: string;
  title: string;
  description: string;
  transport: string;
  tip: string;
  price: ItineraryPrice;
};

export type ItineraryDay = {
  date: string;
  title: string;
  summary: string;
  morning: ItineraryPart;
  afternoon: ItineraryPart;
  evening: ItineraryPart;
};

export type ValidatedItinerary = {
  days: ItineraryDay[];
  tripSummary: string;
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

  const parsed = responseSchema.safeParse(parsedJson.value);
  if (!parsed.success) {
    return { ok: false, message: messageForIssues(parsed.error.issues) };
  }

  const expectedDates = listDates(trip.departureDate, trip.days);
  const actualDates = parsed.data.days.map((day) => day.date);
  if (actualDates.join(",") !== expectedDates.join(",")) {
    return { ok: false, message: dateMessage };
  }

  const sourceUrls = new Set(sources.map((source) => source.url.trim()));
  const days: ItineraryDay[] = [];
  for (const day of parsed.data.days) {
    const pricedDay = priceDay(day, sourceUrls);
    if (!pricedDay.ok) {
      return pricedDay;
    }
    days.push(pricedDay.day);
  }

  return {
    ok: true,
    itinerary: {
      days,
      tripSummary: parsed.data.tripSummary,
    },
  };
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

function priceDay(
  day: ParsedResponse["days"][number],
  sourceUrls: Set<string>,
): { ok: true; day: ItineraryDay } | { ok: false; message: string } {
  const morning = toPart(day.morning, sourceUrls);
  const afternoon = toPart(day.afternoon, sourceUrls);
  const evening = toPart(day.evening, sourceUrls);
  if (!morning.ok) {
    return morning;
  }
  if (!afternoon.ok) {
    return afternoon;
  }
  if (!evening.ok) {
    return evening;
  }

  return {
    ok: true,
    day: {
      date: day.date,
      title: day.title,
      summary: day.summary,
      morning: morning.part,
      afternoon: afternoon.part,
      evening: evening.part,
    },
  };
}

function toPart(
  part: ParsedResponse["days"][number]["morning"],
  sourceUrls: Set<string>,
): { ok: true; part: ItineraryPart } | { ok: false; message: string } {
  const price = toPrice(part.price, sourceUrls);
  if (!price.ok) {
    return price;
  }

  return {
    ok: true,
    part: {
      time: part.time,
      title: part.title,
      description: part.description,
      transport: part.transport,
      tip: part.tip,
      price: price.price,
    },
  };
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
    if (!price.sourceUrl || !isListedHttpsUrl(price.sourceUrl, sourceUrls)) {
      return { ok: false, message: sourceMessage };
    }

    return {
      ok: true,
      price: {
        availability: price.amount === 0 ? "free" : "priced",
        kind: "found",
        scope: price.scope,
        amount: price.amount,
        currency: price.currency,
        sourceUrl: price.sourceUrl.trim(),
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

function isListedHttpsUrl(value: string, sourceUrls: Set<string>) {
  const url = value.trim();
  if (!sourceUrls.has(url)) {
    return false;
  }

  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.username.length === 0 && parsed.password.length === 0;
  } catch {
    return false;
  }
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
