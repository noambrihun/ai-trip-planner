import { connectDB } from "@/lib/db/mongodb";
import { jerusalemDayKey, jerusalemMonthKey } from "@/lib/db/ai-usage";
import { readMapsSettings, type MapsSettings } from "@/lib/google-maps/maps-settings";
import type { MapsSku } from "@/lib/google-maps/place-types";
import { MapsUsageDay, MapsUsageItinerary, MapsUsageMonth } from "@/lib/models/MapsUsage";

export type MapsUsageDecision = "allowed" | "limited" | "unavailable";

export type MapsUsageStore = {
  consume(input: {
    sku: MapsSku;
    userId: string;
    itineraryId?: string;
    now: Date;
    settings: MapsSettings;
  }): Promise<MapsUsageDecision>;
};

const memoryCounts = new Map<string, number>();

export const memoryMapsUsageStore: MapsUsageStore = {
  async consume(input) {
    return consumeWithMemory(input);
  },
};

export async function consumeMapsUsage(
  input: {
    sku: MapsSku;
    userId: string;
    itineraryId?: string;
    now?: Date;
    settings?: MapsSettings;
  },
  store?: MapsUsageStore,
): Promise<MapsUsageDecision> {
  assertServerOnly();
  const settings = input.settings ?? readSettings();
  if (!settings) {
    return "unavailable";
  }

  const payload = {
    sku: input.sku,
    userId: input.userId,
    itineraryId: input.itineraryId,
    now: input.now ?? new Date(),
    settings,
  };

  if (store) {
    return store.consume(payload);
  }

  return consumeWithMongo(payload);
}

function readSettings() {
  const loaded = readMapsSettings();
  return loaded.ok ? loaded.settings : null;
}

async function consumeWithMongo(input: {
  sku: MapsSku;
  userId: string;
  itineraryId?: string;
  now: Date;
  settings: MapsSettings;
}): Promise<MapsUsageDecision> {
  const limits = limitsFor(input.sku, input.settings);
  const day = jerusalemDayKey(input.now);
  const month = jerusalemMonthKey(input.now);

  try {
    await connectDB();
    if (!(await incrementMonth(input.sku, month, limits.siteMonth))) {
      return "limited";
    }
    if (!(await incrementDay(input.sku, "site", "site", day, limits.siteDay))) {
      await decrementMonth(input.sku, month);
      return "limited";
    }
    if (!(await incrementDay(input.sku, "user", input.userId, day, limits.userDay))) {
      await decrementDay(input.sku, "site", "site", day);
      await decrementMonth(input.sku, month);
      return "limited";
    }
    if (input.itineraryId && limits.itinerary !== null) {
      if (!(await incrementItinerary(input.sku, input.itineraryId, limits.itinerary))) {
        await decrementDay(input.sku, "user", input.userId, day);
        await decrementDay(input.sku, "site", "site", day);
        await decrementMonth(input.sku, month);
        return "limited";
      }
    }
    return "allowed";
  } catch {
    return "unavailable";
  }
}

function consumeWithMemory(input: {
  sku: MapsSku;
  userId: string;
  itineraryId?: string;
  now: Date;
  settings: MapsSettings;
}): MapsUsageDecision {
  const limits = limitsFor(input.sku, input.settings);
  const day = jerusalemDayKey(input.now);
  const month = jerusalemMonthKey(input.now);
  const keys = [
    `${input.sku}:month:${month}`,
    `${input.sku}:site:${day}`,
    `${input.sku}:user:${input.userId}:${day}`,
  ];
  const caps = [limits.siteMonth, limits.siteDay, limits.userDay];
  if (input.itineraryId && limits.itinerary !== null) {
    keys.push(`${input.sku}:itinerary:${input.itineraryId}`);
    caps.push(limits.itinerary);
  }

  for (let index = 0; index < keys.length; index += 1) {
    const current = memoryCounts.get(keys[index] ?? "") ?? 0;
    if (current >= (caps[index] ?? 0)) {
      return "limited";
    }
  }
  for (const key of keys) {
    memoryCounts.set(key, (memoryCounts.get(key) ?? 0) + 1);
  }
  return "allowed";
}

export function resetMemoryMapsUsage() {
  memoryCounts.clear();
}

export function readMemoryMapsUsage(key: string) {
  return memoryCounts.get(key) ?? 0;
}

function limitsFor(sku: MapsSku, settings: MapsSettings) {
  if (sku === "textSearch") {
    return {
      siteMonth: settings.textSearchPerSiteMonth,
      siteDay: settings.textSearchPerSiteDay,
      userDay: settings.textSearchPerUserDay,
      itinerary: settings.textSearchPerItinerary,
    };
  }
  return {
    siteMonth: settings.placeDetailsPerSiteMonth,
    siteDay: settings.placeDetailsPerSiteDay,
    userDay: settings.placeDetailsPerUserDay,
    itinerary: 2,
  };
}

async function incrementMonth(sku: MapsSku, month: string, max: number) {
  try {
    const updated = await MapsUsageMonth.findOneAndUpdate(
      { sku, month, count: { $lt: max } },
      { $inc: { count: 1 }, $setOnInsert: { sku, month } },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const updated = await MapsUsageMonth.findOneAndUpdate(
      { sku, month, count: { $lt: max } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

async function decrementMonth(sku: MapsSku, month: string) {
  await MapsUsageMonth.updateOne({ sku, month, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function incrementDay(
  sku: MapsSku,
  scope: "site" | "user",
  key: string,
  day: string,
  max: number,
) {
  try {
    const updated = await MapsUsageDay.findOneAndUpdate(
      { sku, scope, key, day, count: { $lt: max } },
      { $inc: { count: 1 }, $setOnInsert: { sku, scope, key, day } },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const updated = await MapsUsageDay.findOneAndUpdate(
      { sku, scope, key, day, count: { $lt: max } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

async function decrementDay(sku: MapsSku, scope: "site" | "user", key: string, day: string) {
  await MapsUsageDay.updateOne({ sku, scope, key, day, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function incrementItinerary(sku: MapsSku, itineraryId: string, max: number) {
  try {
    const updated = await MapsUsageItinerary.findOneAndUpdate(
      { sku, itineraryId, count: { $lt: max } },
      { $inc: { count: 1 }, $setOnInsert: { sku, itineraryId } },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const updated = await MapsUsageItinerary.findOneAndUpdate(
      { sku, itineraryId, count: { $lt: max } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש במפות זמין רק בצד השרת.");
  }
}
