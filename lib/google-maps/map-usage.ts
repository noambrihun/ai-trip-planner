import { connectDB } from "@/lib/db/mongodb";
import { jerusalemMonthKey } from "@/lib/db/ai-usage";
import { MapsUsageMonth } from "@/lib/models/MapsUsage";
import { MapRateLimit, MapUsageMonth, type MapUsageSku } from "@/lib/models/MapUsage";
import { RoutesUsageMonth } from "@/lib/models/RoutesUsage";
import { pacificMonthKey } from "@/lib/google-maps/routes-usage";

export type MapUsageDecision = "allowed" | "rate_limited" | "unavailable";

export type MapUsageStore = {
  consumeRateLimit(input: { userId: string; ipKey: string; now: Date }): Promise<MapUsageDecision>;
  record(sku: MapUsageSku, now: Date): Promise<number>;
  readMonthCount(sku: MapUsageSku, month: string): Promise<number>;
  readAlertLevel(sku: MapUsageSku, month: string): Promise<number>;
  setAlertLevel(sku: MapUsageSku, month: string, level: number): Promise<boolean>;
  readPlacesMonthCount(month: string): Promise<number>;
  readRoutesPlaceDetailsMonthCount(month: string): Promise<number>;
};

const googleFreeMonthlyCap = 10_000;
const rateWindowMs = 10 * 60 * 1000;
const ratePerUser = 30;
const ratePerIp = 40;

const memory = {
  months: new Map<string, { count: number; alertLevel: number }>(),
  rates: new Map<string, { count: number; expiresAt: number }>(),
  places: new Map<string, number>(),
  routesPlaceDetails: new Map<string, number>(),
};

export const memoryMapUsageStore: MapUsageStore = {
  async consumeRateLimit(input) {
    return consumeMemoryRate(input);
  },
  async record(sku, now) {
    const key = monthKey(sku, pacificMonthKey(now));
    const current = memory.months.get(key) ?? { count: 0, alertLevel: 0 };
    current.count += 1;
    memory.months.set(key, current);
    return current.count;
  },
  async readMonthCount(sku, month) {
    return memory.months.get(monthKey(sku, month))?.count ?? 0;
  },
  async readAlertLevel(sku, month) {
    return memory.months.get(monthKey(sku, month))?.alertLevel ?? 0;
  },
  async setAlertLevel(sku, month, level) {
    const key = monthKey(sku, month);
    const current = memory.months.get(key) ?? { count: 0, alertLevel: 0 };
    if (current.alertLevel >= level) {
      return false;
    }
    current.alertLevel = level;
    memory.months.set(key, current);
    return true;
  },
  async readPlacesMonthCount(month) {
    return memory.places.get(month) ?? 0;
  },
  async readRoutesPlaceDetailsMonthCount(month) {
    return memory.routesPlaceDetails.get(month) ?? 0;
  },
};

export function resetMemoryMapUsage() {
  memory.months.clear();
  memory.rates.clear();
  memory.places.clear();
  memory.routesPlaceDetails.clear();
}

export function setMemoryExternalPlaceDetails(input: {
  placesMonth: string;
  placesCount: number;
  routesMonth: string;
  routesCount: number;
}) {
  memory.places.set(input.placesMonth, input.placesCount);
  memory.routesPlaceDetails.set(input.routesMonth, input.routesCount);
}

export async function consumeMapRateLimit(
  input: { userId: string; ipKey: string; now?: Date },
  store?: MapUsageStore,
): Promise<MapUsageDecision> {
  assertServerOnly();
  return (store ?? mongoStore).consumeRateLimit({
    userId: input.userId,
    ipKey: input.ipKey,
    now: input.now ?? new Date(),
  });
}

export async function recordMapUsage(
  sku: MapUsageSku,
  options?: { now?: Date; store?: MapUsageStore },
): Promise<MapUsageDecision> {
  assertServerOnly();
  const now = options?.now ?? new Date();
  const store = options?.store ?? mongoStore;
  try {
    await store.record(sku, now);
    await maybeAlert(sku, now, store);
    return "allowed";
  } catch {
    return "unavailable";
  }
}

export function notifyMapQuotaAlert(input: {
  sku: MapUsageSku | "placeDetailsCombined";
  month: string;
  count: number;
  limit: number;
  level: 80 | 95;
}) {
  console.warn(
    `[map-quota] ${input.sku} ${input.month} reached ${input.level}% (${input.count}/${input.limit})`,
  );
}

async function maybeAlert(sku: MapUsageSku, now: Date, store: MapUsageStore) {
  const month = pacificMonthKey(now);
  const mapCount = await store.readMonthCount(sku, month);
  const count =
    sku === "placeDetails"
      ? mapCount +
        (await store.readPlacesMonthCount(jerusalemMonthKey(now))) +
        (await store.readRoutesPlaceDetailsMonthCount(month))
      : mapCount;
  const warnAt = Math.ceil(googleFreeMonthlyCap * 0.8);
  const criticalAt = Math.ceil(googleFreeMonthlyCap * 0.95);
  const nextLevel = count >= criticalAt ? 95 : count >= warnAt ? 80 : 0;
  if (nextLevel === 0) {
    return;
  }
  const alertSku = sku === "placeDetails" ? "placeDetails" : "mapLoads";
  const updated = await store.setAlertLevel(alertSku, month, nextLevel);
  if (updated) {
    notifyMapQuotaAlert({
      sku: sku === "placeDetails" ? "placeDetailsCombined" : "mapLoads",
      month,
      count,
      limit: googleFreeMonthlyCap,
      level: nextLevel,
    });
  }
}

const mongoStore: MapUsageStore = {
  async consumeRateLimit(input) {
    try {
      await connectDB();
      const userOk = await incrementRate(`user:${input.userId}`, input.now, ratePerUser);
      const ipOk = await incrementRate(`ip:${input.ipKey}`, input.now, ratePerIp);
      return userOk && ipOk ? "allowed" : "rate_limited";
    } catch {
      return "unavailable";
    }
  },
  async record(sku, now) {
    await connectDB();
    const month = pacificMonthKey(now);
    const updated = await MapUsageMonth.findOneAndUpdate(
      { sku, month },
      { $inc: { count: 1 }, $setOnInsert: { sku, month, alertLevel: 0 } },
      { upsert: true, returnDocument: "after" },
    );
    return updated?.count ?? 0;
  },
  async readMonthCount(sku, month) {
    await connectDB();
    const document = await MapUsageMonth.findOne({ sku, month });
    return document?.count ?? 0;
  },
  async readAlertLevel(sku, month) {
    await connectDB();
    const document = await MapUsageMonth.findOne({ sku, month });
    return document?.alertLevel ?? 0;
  },
  async setAlertLevel(sku, month, level) {
    await connectDB();
    const updated = await MapUsageMonth.findOneAndUpdate(
      { sku, month, alertLevel: { $lt: level } },
      { $set: { alertLevel: level } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  },
  async readPlacesMonthCount(month) {
    await connectDB();
    const document = await MapsUsageMonth.findOne({ sku: "placeDetails", month });
    return document?.count ?? 0;
  },
  async readRoutesPlaceDetailsMonthCount(month) {
    await connectDB();
    const document = await RoutesUsageMonth.findOne({ sku: "placeDetails", month });
    return document?.count ?? 0;
  },
};

async function incrementRate(key: string, now: Date, limit: number) {
  const expiresAt = new Date(now.getTime() + rateWindowMs);
  const existing = await MapRateLimit.findOne({ key });
  if (!existing || existing.expiresAt.getTime() <= now.getTime()) {
    await MapRateLimit.findOneAndUpdate(
      { key },
      { $set: { count: 1, expiresAt } },
      { upsert: true },
    );
    return true;
  }
  if (existing.count >= limit) {
    return false;
  }
  await MapRateLimit.updateOne({ key }, { $inc: { count: 1 } });
  return true;
}

function consumeMemoryRate(input: { userId: string; ipKey: string; now: Date }): MapUsageDecision {
  const userOk = incrementMemoryRate(`user:${input.userId}`, input.now, ratePerUser);
  const ipOk = incrementMemoryRate(`ip:${input.ipKey}`, input.now, ratePerIp);
  return userOk && ipOk ? "allowed" : "rate_limited";
}

function incrementMemoryRate(key: string, now: Date, limit: number) {
  const current = memory.rates.get(key);
  if (!current || current.expiresAt <= now.getTime()) {
    memory.rates.set(key, { count: 1, expiresAt: now.getTime() + rateWindowMs });
    return true;
  }
  if (current.count >= limit) {
    return false;
  }
  current.count += 1;
  return true;
}

function monthKey(sku: MapUsageSku, month: string) {
  return `${sku}:${month}`;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש במפה זמין רק בצד השרת.");
  }
}
