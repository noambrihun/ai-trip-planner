import mongoose, { type Model } from "mongoose";

export const aiUsageEventStatuses = [
  "claiming",
  "reserved",
  "sent",
  "settling",
  "settled",
  "charging",
  "charged",
  "releasing",
  "released",
  "rejected",
] as const;

export type AiUsageEventStatus = (typeof aiUsageEventStatuses)[number];

export type AiUsageMonthData = {
  month: string;
  count: number;
  reservedCents: number;
  spentCents: number;
  createdAt: Date;
  updatedAt: Date;
};

export type AiUsageDayData = {
  scope: "user" | "ip";
  key: string;
  day: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export const activeAiUsageLockStatuses = [
  "claiming",
  "reserved",
  "sent",
  "settling",
  "charging",
  "releasing",
] as const;

export type AiUsageEventData = {
  requestId: string;
  tripId?: string;
  userId: string;
  ipKey: string;
  day: string;
  month: string;
  status: AiUsageEventStatus;
  reservedCents: number;
  spentCents: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  webSearchRequests: number | null;
  monthHeld: boolean;
  userHeld: boolean;
  ipHeld: boolean;
  monthApplied: boolean;
  rejectCode: "daily" | "monthly" | "budget" | "ip" | "unavailable" | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const monthSchema = new mongoose.Schema<AiUsageMonthData>(
  {
    month: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
    reservedCents: { type: Number, required: true, min: 0 },
    spentCents: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "ai_usage_months" },
);

monthSchema.index({ month: 1 }, { unique: true });

const daySchema = new mongoose.Schema<AiUsageDayData>(
  {
    scope: { type: String, required: true, enum: ["user", "ip"] },
    key: { type: String, required: true },
    day: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "ai_usage_days" },
);

daySchema.index({ scope: 1, key: 1, day: 1 }, { unique: true });

const eventSchema = new mongoose.Schema<AiUsageEventData>(
  {
    requestId: { type: String, required: true },
    tripId: { type: String, trim: true },
    userId: { type: String, required: true },
    ipKey: { type: String, required: true },
    day: { type: String, required: true },
    month: { type: String, required: true },
    status: { type: String, required: true, enum: aiUsageEventStatuses },
    reservedCents: { type: Number, required: true, min: 0 },
    spentCents: { type: Number, default: null },
    inputTokens: { type: Number, default: null },
    outputTokens: { type: Number, default: null },
    totalTokens: { type: Number, default: null },
    webSearchRequests: { type: Number, default: null },
    monthHeld: { type: Boolean, required: true },
    userHeld: { type: Boolean, required: true },
    ipHeld: { type: Boolean, required: true },
    monthApplied: { type: Boolean, required: true },
    rejectCode: {
      type: String,
      default: null,
      enum: ["daily", "monthly", "budget", "ip", "unavailable", null],
    },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: "ai_usage_events" },
);

eventSchema.index({ requestId: 1 }, { unique: true });
eventSchema.index({ month: 1, status: 1, expiresAt: 1 });
eventSchema.index(
  { tripId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      tripId: { $type: "string" },
      status: { $in: [...activeAiUsageLockStatuses] },
    },
  },
);

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל השימוש ב-AI זמין רק בצד השרת.");
  }
}

function modelFor<T>(name: string, schema: mongoose.Schema<T>) {
  assertServerOnly();
  const existing = mongoose.models[name] as Model<T> | undefined;
  if (existing && name === "AiUsageEvent" && !existing.schema.path("tripId")) {
    mongoose.deleteModel(name);
  } else if (existing) {
    return existing;
  }

  return mongoose.model<T>(name, schema);
}

export const AiUsageMonth = modelFor("AiUsageMonth", monthSchema);
export const AiUsageDay = modelFor("AiUsageDay", daySchema);
export const AiUsageEvent = modelFor("AiUsageEvent", eventSchema);
