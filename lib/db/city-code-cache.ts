import { createHash } from "node:crypto";
import mongoose, { type Model } from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import type { CityCodeSearchResult } from "@/lib/flights/airlabs";

type CityCodeCacheEntry = {
  cacheKey: string;
  payload: CityCodeSearchResult;
  expiresAt: Date;
};

const cityCodeCacheSchema = new mongoose.Schema<CityCodeCacheEntry>(
  {
    cacheKey: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "city_code_cache" },
);

cityCodeCacheSchema.index({ cacheKey: 1 }, { unique: true });
cityCodeCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מטמון קודי הערים זמין רק בצד השרת.");
  }
}

function cacheModel() {
  const existing = mongoose.models.CityCodeCache as Model<CityCodeCacheEntry> | undefined;
  return existing ?? mongoose.model<CityCodeCacheEntry>("CityCodeCache", cityCodeCacheSchema);
}

const CityCodeCache = cacheModel();

function cacheKeyFor(query: string, language: string) {
  return createHash("sha256").update(`${language}\n${query}`).digest("hex");
}

function isCachedResult(value: unknown): value is CityCodeSearchResult {
  if (!value || typeof value !== "object") {
    return false;
  }

  const result = value as CityCodeSearchResult;
  if (result.ok === true) {
    return typeof result.city?.cityCode === "string";
  }

  if (result.ok !== false) {
    return false;
  }

  if (result.code === "not_found") {
    return typeof result.message === "string";
  }

  if (result.code === "multiple") {
    return Array.isArray(result.cities);
  }

  return false;
}

export async function readCityCodeCache(query: string, language: string) {
  assertServerOnly();
  try {
    await connectDB();
    const entry = await CityCodeCache.findOne({ cacheKey: cacheKeyFor(query, language) });
    if (!entry || entry.expiresAt.getTime() <= Date.now()) {
      return null;
    }

    return isCachedResult(entry.payload) ? entry.payload : null;
  } catch {
    return null;
  }
}

export async function writeCityCodeCache(
  query: string,
  language: string,
  payload: CityCodeSearchResult,
  ttlMs: number,
) {
  assertServerOnly();
  const expiresAt = new Date(Date.now() + ttlMs);
  try {
    await connectDB();
    await CityCodeCache.findOneAndUpdate(
      { cacheKey: cacheKeyFor(query, language) },
      { cacheKey: cacheKeyFor(query, language), payload, expiresAt },
      { upsert: true, returnDocument: "after" },
    );
  } catch {
    return;
  }
}
