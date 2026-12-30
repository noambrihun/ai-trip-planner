import mongoose, { type Model } from "mongoose";
import { routeSkus, type RouteSku } from "@/lib/google-maps/route-types";

export type RoutesUsageMonthData = {
  sku: RouteSku;
  month: string;
  count: number;
  alertLevel: number;
  createdAt: Date;
  updatedAt: Date;
};

export type RoutesUsageUserData = {
  sku: RouteSku;
  month: string;
  userId: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export type RoutesUsageTripData = {
  sku: RouteSku;
  month: string;
  tripId: string;
  userId: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export type RoutesUsageDayData = {
  sku: RouteSku;
  day: string;
  scope: "user" | "trip" | "ip";
  key: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export type RoutesRateLimitData = {
  action: string;
  key: string;
  count: number;
  expiresAt: Date;
};

export type RoutesInflightData = {
  key: string;
  ownerId: string;
  expiresAt: Date;
};

const monthSchema = new mongoose.Schema<RoutesUsageMonthData>(
  {
    sku: { type: String, required: true, enum: routeSkus },
    month: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
    alertLevel: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true, collection: "routes_usage_months" },
);
monthSchema.index({ sku: 1, month: 1 }, { unique: true });

const userSchema = new mongoose.Schema<RoutesUsageUserData>(
  {
    sku: { type: String, required: true, enum: routeSkus },
    month: { type: String, required: true },
    userId: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "routes_usage_users" },
);
userSchema.index({ sku: 1, month: 1, userId: 1 }, { unique: true });

const tripSchema = new mongoose.Schema<RoutesUsageTripData>(
  {
    sku: { type: String, required: true, enum: routeSkus },
    month: { type: String, required: true },
    tripId: { type: String, required: true },
    userId: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "routes_usage_trips" },
);
tripSchema.index({ sku: 1, month: 1, tripId: 1 }, { unique: true });

const daySchema = new mongoose.Schema<RoutesUsageDayData>(
  {
    sku: { type: String, required: true, enum: routeSkus },
    day: { type: String, required: true },
    scope: { type: String, required: true, enum: ["user", "trip", "ip"] },
    key: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "routes_usage_days" },
);
daySchema.index({ sku: 1, day: 1, scope: 1, key: 1 }, { unique: true });

const rateSchema = new mongoose.Schema<RoutesRateLimitData>(
  {
    action: { type: String, required: true },
    key: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "routes_rate_limits" },
);
rateSchema.index({ action: 1, key: 1 }, { unique: true });
rateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const inflightSchema = new mongoose.Schema<RoutesInflightData>(
  {
    key: { type: String, required: true },
    ownerId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "routes_inflight" },
);
inflightSchema.index({ key: 1 }, { unique: true });
inflightSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש בחישובי הגעה זמין רק בצד השרת.");
  }
}

function modelFor<T>(name: string, schema: mongoose.Schema<T>) {
  assertServerOnly();
  const existing = mongoose.models[name] as Model<T> | undefined;
  return existing ?? mongoose.model<T>(name, schema);
}

export const RoutesUsageMonth = modelFor("RoutesUsageMonth", monthSchema);
export const RoutesUsageUser = modelFor("RoutesUsageUser", userSchema);
export const RoutesUsageTrip = modelFor("RoutesUsageTrip", tripSchema);
export const RoutesUsageDay = modelFor("RoutesUsageDay", daySchema);
export const RoutesRateLimit = modelFor("RoutesRateLimit", rateSchema);
export const RoutesInflight = modelFor("RoutesInflight", inflightSchema);
