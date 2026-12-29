import mongoose, { type Model } from "mongoose";
import type { MapsSku } from "@/lib/google-maps/place-types";

export type MapsUsageMonthData = {
  sku: MapsSku;
  month: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MapsUsageDayData = {
  sku: MapsSku;
  scope: "site" | "user";
  key: string;
  day: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MapsUsageItineraryData = {
  sku: MapsSku;
  itineraryId: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
};

const monthSchema = new mongoose.Schema<MapsUsageMonthData>(
  {
    sku: { type: String, required: true, enum: ["textSearch", "placeDetails"] },
    month: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "maps_usage_months" },
);
monthSchema.index({ sku: 1, month: 1 }, { unique: true });

const daySchema = new mongoose.Schema<MapsUsageDayData>(
  {
    sku: { type: String, required: true, enum: ["textSearch", "placeDetails"] },
    scope: { type: String, required: true, enum: ["site", "user"] },
    key: { type: String, required: true },
    day: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "maps_usage_days" },
);
daySchema.index({ sku: 1, scope: 1, key: 1, day: 1 }, { unique: true });

const itinerarySchema = new mongoose.Schema<MapsUsageItineraryData>(
  {
    sku: { type: String, required: true, enum: ["textSearch", "placeDetails"] },
    itineraryId: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: "maps_usage_itineraries" },
);
itinerarySchema.index({ sku: 1, itineraryId: 1 }, { unique: true });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש במפות זמין רק בצד השרת.");
  }
}

function modelFor<T>(name: string, schema: mongoose.Schema<T>) {
  assertServerOnly();
  const existing = mongoose.models[name] as Model<T> | undefined;
  return existing ?? mongoose.model<T>(name, schema);
}

export const MapsUsageMonth = modelFor("MapsUsageMonth", monthSchema);
export const MapsUsageDay = modelFor("MapsUsageDay", daySchema);
export const MapsUsageItinerary = modelFor("MapsUsageItinerary", itinerarySchema);
