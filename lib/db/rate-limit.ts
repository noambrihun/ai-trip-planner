import mongoose, { type Model } from "mongoose";
import { connectDB } from "@/lib/db/mongodb";

type RateLimitBucket = {
  action: string;
  key: string;
  count: number;
  expiresAt: Date;
};

type MonthlyAirLabsUsage = {
  month: string;
  count: number;
};

const rateLimitSchema = new mongoose.Schema<RateLimitBucket>(
  {
    action: { type: String, required: true },
    key: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "rate_limit_buckets" },
);

rateLimitSchema.index({ action: 1, key: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const monthlyUsageSchema = new mongoose.Schema<MonthlyAirLabsUsage>(
  {
    month: { type: String, required: true },
    count: { type: Number, required: true },
  },
  { collection: "airlabs_monthly_usage" },
);

monthlyUsageSchema.index({ month: 1 }, { unique: true });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("הגבלת הבקשות זמינה רק בצד השרת.");
  }
}

function modelFor<T>(name: string, schema: mongoose.Schema<T>) {
  const existing = mongoose.models[name] as Model<T> | undefined;
  return existing ?? mongoose.model<T>(name, schema);
}

const RateLimitBucketModel = modelFor("RateLimitBucket", rateLimitSchema);
const MonthlyAirLabsUsageModel = modelFor("AirLabsMonthlyUsage", monthlyUsageSchema);

export type LimitDecision = "allowed" | "limited" | "unavailable";

function isDuplicateKeyError(error: unknown) {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3 || seen.has(value)) {
      return;
    }
    seen.add(value);
    const record = value as { code?: unknown; cause?: unknown };
    if (record.code === 11000) {
      return;
    }
    visit(record.cause, depth + 1);
  };
  visit(error, 0);
  return [...seen].some(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      "code" in value &&
      (value as { code?: unknown }).code === 11000,
  );
}

function currentMonthKey() {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}`;
}

export async function releaseRateLimit(action: string, key: string) {
  assertServerOnly();
  try {
    await connectDB();
    await RateLimitBucketModel.findOneAndUpdate(
      { action, key, count: { $gt: 0 } },
      { $inc: { count: -1 } },
    );
  } catch {
    return;
  }
}

export async function consumeRateLimit(
  action: string,
  key: string,
  limit: number,
  windowMs: number,
): Promise<LimitDecision> {
  assertServerOnly();
  try {
    await connectDB();
    const count = await increaseWindow(action, key, windowMs);
    return count <= limit ? "allowed" : "limited";
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      try {
        const count = await increaseWindow(action, key, windowMs);
        return count <= limit ? "allowed" : "limited";
      } catch {
        return "unavailable";
      }
    }
    return "unavailable";
  }
}

async function increaseWindow(action: string, key: string, windowMs: number) {
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + windowMs);
  const bucket = await RateLimitBucketModel.findOneAndUpdate(
    { action, key },
    [
      {
        $set: {
          action,
          key,
          count: {
            $cond: [
              {
                $or: [
                  { $eq: [{ $ifNull: ["$expiresAt", null] }, null] },
                  { $lte: ["$expiresAt", now] },
                ],
              },
              1,
              { $add: [{ $ifNull: ["$count", 0] }, 1] },
            ],
          },
          expiresAt: {
            $cond: [
              {
                $or: [
                  { $eq: [{ $ifNull: ["$expiresAt", null] }, null] },
                  { $lte: ["$expiresAt", now] },
                ],
              },
              nextExpiry,
              "$expiresAt",
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after", updatePipeline: true },
  );

  return bucket?.count ?? limitFallback();
}

function limitFallback() {
  return Number.MAX_SAFE_INTEGER;
}

export async function consumeMonthlyAirLabsRequest(limit: number | null): Promise<LimitDecision> {
  assertServerOnly();
  if (limit === null) {
    return "allowed";
  }

  const month = currentMonthKey();
  try {
    await connectDB();
    const usage = await MonthlyAirLabsUsageModel.findOneAndUpdate(
      { month, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { month } },
      { upsert: true, returnDocument: "after" },
    );
    return usage ? "allowed" : "limited";
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      return "unavailable";
    }

    try {
      const usage = await MonthlyAirLabsUsageModel.findOneAndUpdate(
        { month, count: { $lt: limit } },
        { $inc: { count: 1 } },
        { returnDocument: "after" },
      );
      return usage ? "allowed" : "limited";
    } catch {
      return "unavailable";
    }
  }
}
