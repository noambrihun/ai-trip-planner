const textSchema = {
  type: "string",
  minLength: 1,
  maxLength: 2000,
} as const;

const nullableStringSchema = {
  anyOf: [{ type: "string" }, { type: "null" }],
} as const;

const nullableNumberSchema = {
  anyOf: [{ type: "number" }, { type: "null" }],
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

const partSchema = {
  type: "object",
  additionalProperties: false,
  required: ["time", "title", "description", "transport", "tip", "price"],
  properties: {
    time: textSchema,
    title: textSchema,
    description: textSchema,
    transport: textSchema,
    tip: textSchema,
    price: priceSchema,
  },
} as const;

const daySchema = {
  type: "object",
  additionalProperties: false,
  required: ["date", "title", "summary", "morning", "afternoon", "evening"],
  properties: {
    date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    title: textSchema,
    summary: textSchema,
    morning: partSchema,
    afternoon: partSchema,
    evening: partSchema,
  },
} as const;

export const itineraryResponseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["days", "tripSummary"],
  properties: {
    days: {
      type: "array",
      minItems: 1,
      maxItems: 30,
      items: daySchema,
    },
    tripSummary: textSchema,
  },
} as const;

export const itineraryResponseFormat = {
  type: "json_schema" as const,
  name: "itinerary_response",
  strict: true,
  schema: itineraryResponseJsonSchema,
};
