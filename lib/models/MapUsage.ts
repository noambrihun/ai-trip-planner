import mongoose, { type Model } from "mongoose";

export const mapUsageSkus = ["mapLoads", "placeDetails"] as const;
export type MapUsageSku = (typeof mapUsageSkus)[number];

export type MapUsageMonthData = {
  sku: MapUsageSku;
  month: string;
  count: number;
  alertLevel: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MapRateLimitData = {
  key: string;
  count: number;
  expiresAt: Date;
};

const monthSchema = new mongoose.Schema<MapUsageMonthData>(
  {
    sku: { type: String, required: true, enum: mapUsageSkus },
    month: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
    alertLevel: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true, collection: "map_usage_months" },
);
monthSchema.index({ sku: 1, month: 1 }, { unique: true });

const rateSchema = new mongoose.Schema<MapRateLimitData>(
  {
    key: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "map_rate_limits" },
);
rateSchema.index({ key: 1 }, { unique: true });
rateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש במפה זמין רק בצד השרת.");
  }
}

function modelFor<T>(name: string, schema: mongoose.Schema<T>) {
  assertServerOnly();
  const existing = mongoose.models[name] as Model<T> | undefined;
  return existing ?? mongoose.model<T>(name, schema);
}

export const MapUsageMonth = modelFor("MapUsageMonth", monthSchema);
export const MapRateLimit = modelFor("MapRateLimit", rateSchema);
