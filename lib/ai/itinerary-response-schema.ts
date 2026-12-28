import { itineraryActivityCategories } from "@/lib/itinerary/activity-categories";

const textSchema = {
  type: "string",
  minLength: 1,
  maxLength: 2000,
} as const;

const nullableTextSchema = {
  anyOf: [textSchema, { type: "null" }],
} as const;

const nullableStringSchema = {
  anyOf: [{ type: "string" }, { type: "null" }],
} as const;

const nullableNumberSchema = {
  anyOf: [{ type: "number" }, { type: "null" }],
} as const;

const nullableIntegerSchema = {
  anyOf: [{ type: "integer", minimum: 1, maximum: 720 }, { type: "null" }],
} as const;

const timeSchema = {
  type: "string",
  pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
} as const;

const nullableTimeSchema = {
  anyOf: [timeSchema, { type: "null" }],
} as const;

const priceSchema = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "scope", "amount", "currency", "sourceUrl"],
  properties: {
    kind: { type: "string", enum: ["found", "estimate"] },
    scope: {
      anyOf: [{ type: "string", enum: ["person", "group"] }, { type: "null" }],
    },
    amount: nullableNumberSchema,
    currency: nullableStringSchema,
    sourceUrl: nullableStringSchema,
  },
} as const;

const activitySchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "startTime",
    "endTime",
    "durationMinutes",
    "title",
    "originalName",
    "category",
    "area",
    "description",
    "highlight",
    "whatToDo",
    "transport",
    "tip",
    "sourceUrl",
    "price",
  ],
  properties: {
    startTime: timeSchema,
    endTime: nullableTimeSchema,
    durationMinutes: nullableIntegerSchema,
    title: textSchema,
    originalName: nullableTextSchema,
    category: {
      anyOf: [{ type: "string", enum: [...itineraryActivityCategories] }, { type: "null" }],
    },
    area: nullableTextSchema,
    description: textSchema,
    highlight: nullableTextSchema,
    whatToDo: nullableTextSchema,
    transport: nullableTextSchema,
    tip: nullableTextSchema,
    sourceUrl: nullableStringSchema,
    price: priceSchema,
  },
} as const;

const activityListSchema = {
  type: "array",
  minItems: 0,
  maxItems: 6,
  items: activitySchema,
} as const;

const daySchema = {
  type: "object",
  additionalProperties: false,
  required: ["date", "title", "summary", "morning", "afternoon", "evening"],
  properties: {
    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    title: textSchema,
    summary: textSchema,
    morning: activityListSchema,
    afternoon: activityListSchema,
    evening: activityListSchema,
  },
} as const;

export const itineraryResponseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "days", "tripSummary", "tripNotes"],
  properties: {
    schemaVersion: { type: "integer", enum: [2] },
    days: {
      type: "array",
      minItems: 1,
      maxItems: 30,
      items: daySchema,
    },
    tripSummary: textSchema,
    tripNotes: nullableTextSchema,
  },
} as const;

export const itineraryResponseFormat = {
  type: "json_schema" as const,
  name: "itinerary_response",
  strict: true,
  schema: itineraryResponseJsonSchema,
};
