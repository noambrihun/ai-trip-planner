import { randomUUID } from "node:crypto";
import { connectDB } from "@/lib/db/mongodb";
import type { RouteSku } from "@/lib/google-maps/route-types";
import { readRoutesSettings, type RoutesSettings } from "@/lib/google-maps/routes-settings";
import {
  RoutesInflight,
  RoutesRateLimit,
  RoutesUsageDay,
  RoutesUsageMonth,
  RoutesUsageTrip,
  RoutesUsageUser,
} from "@/lib/models/RoutesUsage";

export type RoutesUsageDecision = "allowed" | "limited" | "rate_limited" | "duplicate" | "unavailable";

export type RoutesLockResult =
  | { ok: true; ownerId: string }
  | { ok: false; decision: Exclude<RoutesUsageDecision, "allowed"> };

export type RoutesUsageStore = {
  consumeRateLimit(input: {
    userId: string;
    tripId: string;
    ipKey: string;
    now: Date;
    settings: RoutesSettings;
  }): Promise<RoutesUsageDecision>;
  acquireLock(key: string, now: Date, ttlMs: number): Promise<RoutesLockResult>;
  releaseLock(key: string, ownerId: string): Promise<void>;
  consumeSku(input: {
    sku: RouteSku;
    userId: string;
    tripId: string;
    ipKey: string;
    now: Date;
    settings: RoutesSettings;
  }): Promise<RoutesUsageDecision>;
  releaseSku(input: {
    sku: RouteSku;
    userId: string;
    tripId: string;
    ipKey: string;
    now: Date;
  }): Promise<void>;
  readMonthCount(sku: RouteSku, month: string): Promise<number>;
  readAverages(sku: RouteSku, month: string): Promise<{ perUser: number; perTrip: number }>;
};

const memory = {
  months: new Map<string, { count: number; alertLevel: number }>(),
  users: new Map<string, number>(),
  trips: new Map<string, number>(),
  days: new Map<string, number>(),
  rates: new Map<string, { count: number; expiresAt: number }>(),
  locks: new Map<string, { ownerId: string; expiresAt: number }>(),
};

export const memoryRoutesUsageStore: RoutesUsageStore = {
  consumeRateLimit: async (input) => consumeRateLimitMemory(input),
  acquireLock: async (key, now, ttlMs) => acquireLockMemory(key, now, ttlMs),
  releaseLock: async (key, ownerId) => {
    const current = memory.locks.get(key);
    if (current?.ownerId === ownerId) {
      memory.locks.delete(key);
    }
  },
  consumeSku: async (input) => consumeSkuMemory(input),
  releaseSku: async (input) => releaseSkuMemory(input),
  readMonthCount: async (sku, month) => memory.months.get(`${sku}:${month}`)?.count ?? 0,
  readAverages: async (sku, month) => readAveragesMemory(sku, month),
};

export function resetMemoryRoutesUsage() {
  memory.months.clear();
  memory.users.clear();
  memory.trips.clear();
  memory.days.clear();
  memory.rates.clear();
  memory.locks.clear();
}

export function pacificDayKey(now: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function pacificMonthKey(now: Date) {
  return pacificDayKey(now).slice(0, 7);
}

export function notifyRoutesQuotaAlert(input: {
  sku: RouteSku;
  month: string;
  count: number;
  limit: number;
  level: 80 | 95;
}) {
  console.warn(
    `[routes-quota] ${input.sku} ${input.month} reached ${input.level}% (${input.count}/${input.limit})`,
  );
}

export async function consumeRoutesRateLimit(
  input: {
    userId: string;
    tripId: string;
    ipKey: string;
    now?: Date;
    settings?: RoutesSettings;
  },
  store?: RoutesUsageStore,
): Promise<RoutesUsageDecision> {
  assertServerOnly();
  const settings = input.settings ?? readSettings();
  if (!settings) {
    return "unavailable";
  }
  const payload = { ...input, now: input.now ?? new Date(), settings };
  return (store ?? mongoStore).consumeRateLimit(payload);
}

export async function acquireRoutesLock(
  key: string,
  options?: { now?: Date; ttlMs?: number; store?: RoutesUsageStore },
): Promise<RoutesLockResult> {
  assertServerOnly();
  const settings = readSettings();
  const ttlMs = options?.ttlMs ?? settings?.inflightTtlMs ?? 90_000;
  return (options?.store ?? mongoStore).acquireLock(key, options?.now ?? new Date(), ttlMs);
}

export async function releaseRoutesLock(key: string, ownerId: string, store?: RoutesUsageStore) {
  assertServerOnly();
  await (store ?? mongoStore).releaseLock(key, ownerId);
}

export async function consumeRoutesSku(
  input: {
    sku: RouteSku;
    userId: string;
    tripId: string;
    ipKey: string;
    now?: Date;
    settings?: RoutesSettings;
  },
  store?: RoutesUsageStore,
): Promise<RoutesUsageDecision> {
  assertServerOnly();
  const settings = input.settings ?? readSettings();
  if (!settings) {
    return "unavailable";
  }
  return (store ?? mongoStore).consumeSku({
    ...input,
    now: input.now ?? new Date(),
    settings,
  });
}

export async function releaseRoutesSku(
  input: {
    sku: RouteSku;
    userId: string;
    tripId: string;
    ipKey: string;
    now?: Date;
  },
  store?: RoutesUsageStore,
) {
  assertServerOnly();
  await (store ?? mongoStore).releaseSku({ ...input, now: input.now ?? new Date() });
}

export async function readRoutesMonthCount(sku: RouteSku, now: Date, store?: RoutesUsageStore) {
  return (store ?? mongoStore).readMonthCount(sku, pacificMonthKey(now));
}

export async function readRoutesAverages(sku: RouteSku, now: Date, store?: RoutesUsageStore) {
  return (store ?? mongoStore).readAverages(sku, pacificMonthKey(now));
}

const mongoStore: RoutesUsageStore = {
  consumeRateLimit: consumeRateLimitMongo,
  acquireLock: acquireLockMongo,
  releaseLock: releaseLockMongo,
  consumeSku: consumeSkuMongo,
  releaseSku: releaseSkuMongo,
  readMonthCount: async (sku, month) => {
    await connectDB();
    const document = await RoutesUsageMonth.findOne({ sku, month });
    return document?.count ?? 0;
  },
  readAverages: async (sku, month) => {
    await connectDB();
    const monthDoc = await RoutesUsageMonth.findOne({ sku, month });
    const users = await RoutesUsageUser.countDocuments({ sku, month, count: { $gt: 0 } });
    const trips = await RoutesUsageTrip.countDocuments({ sku, month, count: { $gt: 0 } });
    const total = monthDoc?.count ?? 0;
    return {
      perUser: users === 0 ? 0 : total / users,
      perTrip: trips === 0 ? 0 : total / trips,
    };
  },
};

async function consumeRateLimitMongo(input: {
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
}): Promise<RoutesUsageDecision> {
  try {
    await connectDB();
    const checks = [
      ["user", input.userId, input.settings.ratePerUser],
      ["trip", input.tripId, input.settings.ratePerTrip],
      ["ip", input.ipKey, input.settings.ratePerIp],
    ] as const;

    for (const [scope, key, limit] of checks) {
      const allowed = await increaseRateWindow(`routes-${scope}`, key, limit, input.settings.rateWindowMs, input.now);
      if (!allowed) {
        return "rate_limited";
      }
    }
    return "allowed";
  } catch {
    return "unavailable";
  }
}

async function increaseRateWindow(
  action: string,
  key: string,
  limit: number,
  windowMs: number,
  now: Date,
) {
  const nextExpiry = new Date(now.getTime() + windowMs);
  const bucket = await RoutesRateLimit.findOneAndUpdate(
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
  return (bucket?.count ?? Number.MAX_SAFE_INTEGER) <= limit;
}

async function acquireLockMongo(key: string, now: Date, ttlMs: number): Promise<RoutesLockResult> {
  const ownerId = randomUUID();
  const expiresAt = new Date(now.getTime() + ttlMs);

  try {
    await connectDB();
    const renewed = await RoutesInflight.findOneAndUpdate(
      { key, expiresAt: { $lte: now } },
      { $set: { ownerId, expiresAt } },
      { returnDocument: "after" },
    );
    if (renewed) {
      return { ok: true, ownerId };
    }

    await RoutesInflight.create({ key, ownerId, expiresAt });
    return { ok: true, ownerId };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { ok: false, decision: "duplicate" };
    }
    return { ok: false, decision: "unavailable" };
  }
}

async function releaseLockMongo(key: string, ownerId: string) {
  try {
    await connectDB();
    await RoutesInflight.deleteOne({ key, ownerId });
  } catch {
    console.warn("[routes-quota] failed to release inflight lock");
  }
}

async function consumeSkuMongo(input: {
  sku: RouteSku;
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
}): Promise<RoutesUsageDecision> {
  const month = pacificMonthKey(input.now);
  const day = pacificDayKey(input.now);
  const monthLimit = monthLimitFor(input.sku, input.settings);

  try {
    await connectDB();
    const monthDoc = await incrementMonth(input.sku, month, monthLimit);
    if (!monthDoc) {
      return "limited";
    }
    await maybeAlert(input.sku, month, monthDoc.count, monthLimit, input.settings);

    if (!(await incrementUser(input.sku, month, input.userId))) {
      await decrementMonth(input.sku, month);
      return "unavailable";
    }
    if (!(await incrementTrip(input.sku, month, input.tripId, input.userId))) {
      await decrementUser(input.sku, month, input.userId);
      await decrementMonth(input.sku, month);
      return "unavailable";
    }

    const dayChecks = [
      ["user", input.userId, input.sku === "computeRoutes" ? input.settings.userDay : null],
      ["trip", input.tripId, input.sku === "computeRoutes" ? input.settings.tripDay : null],
      ["ip", input.ipKey, input.sku === "computeRoutes" ? input.settings.ipDay : null],
    ] as const;

    for (const [scope, key, limit] of dayChecks) {
      const allowed = await incrementDay(input.sku, day, scope, key, limit);
      if (!allowed) {
        await rollbackSku(input, month, day, scope);
        return "limited";
      }
    }

    return "allowed";
  } catch {
    return "unavailable";
  }
}

async function rollbackSku(
  input: { sku: RouteSku; userId: string; tripId: string; ipKey: string },
  month: string,
  day: string,
  failedScope: "user" | "trip" | "ip",
) {
  if (failedScope === "trip" || failedScope === "ip") {
    await decrementDay(input.sku, day, "user", input.userId);
  }
  if (failedScope === "ip") {
    await decrementDay(input.sku, day, "trip", input.tripId);
  }
  await decrementTrip(input.sku, month, input.tripId);
  await decrementUser(input.sku, month, input.userId);
  await decrementMonth(input.sku, month);
}

async function releaseSkuMongo(input: {
  sku: RouteSku;
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
}) {
  const month = pacificMonthKey(input.now);
  const day = pacificDayKey(input.now);
  try {
    await connectDB();
    await decrementDay(input.sku, day, "ip", input.ipKey);
    await decrementDay(input.sku, day, "trip", input.tripId);
    await decrementDay(input.sku, day, "user", input.userId);
    await decrementTrip(input.sku, month, input.tripId);
    await decrementUser(input.sku, month, input.userId);
    await decrementMonth(input.sku, month);
  } catch {
    console.warn("[routes-quota] failed to release usage counters");
  }
}

async function incrementMonth(sku: RouteSku, month: string, max: number) {
  try {
    return await RoutesUsageMonth.findOneAndUpdate(
      { sku, month, count: { $lt: max } },
      { $inc: { count: 1 }, $setOnInsert: { sku, month, alertLevel: 0 } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    return RoutesUsageMonth.findOneAndUpdate(
      { sku, month, count: { $lt: max } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
  }
}

async function maybeAlert(
  sku: RouteSku,
  month: string,
  count: number,
  limit: number,
  settings: RoutesSettings,
) {
  const warnAt = Math.ceil((limit * settings.alertWarnPercent) / 100);
  const criticalAt = Math.ceil((limit * settings.alertCriticalPercent) / 100);
  const nextLevel = count >= criticalAt ? 95 : count >= warnAt ? 80 : 0;
  if (nextLevel === 0) {
    return;
  }

  const updated = await RoutesUsageMonth.findOneAndUpdate(
    { sku, month, alertLevel: { $lt: nextLevel } },
    { $set: { alertLevel: nextLevel } },
    { returnDocument: "after" },
  );
  if (updated) {
    notifyRoutesQuotaAlert({
      sku,
      month,
      count,
      limit,
      level: nextLevel === 95 ? 95 : 80,
    });
  }
}

async function incrementUser(sku: RouteSku, month: string, userId: string) {
  const filter = { sku, month, userId };
  try {
    const updated = await RoutesUsageUser.findOneAndUpdate(
      filter,
      { $inc: { count: 1 }, $setOnInsert: filter },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const updated = await RoutesUsageUser.findOneAndUpdate(
      filter,
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

async function incrementTrip(sku: RouteSku, month: string, tripId: string, userId: string) {
  const filter = { sku, month, tripId };
  try {
    const updated = await RoutesUsageTrip.findOneAndUpdate(
      filter,
      { $inc: { count: 1 }, $setOnInsert: { ...filter, userId } },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const updated = await RoutesUsageTrip.findOneAndUpdate(
      filter,
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

async function incrementDay(
  sku: RouteSku,
  day: string,
  scope: "user" | "trip" | "ip",
  key: string,
  limit: number | null,
) {
  const filter = { sku, day, scope, key };
  const query = limit === null ? filter : { ...filter, count: { $lt: limit } };
  try {
    const updated = await RoutesUsageDay.findOneAndUpdate(
      query,
      { $inc: { count: 1 }, $setOnInsert: filter },
      { upsert: true, returnDocument: "after" },
    );
    return Boolean(updated);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    if (limit === null) {
      const updated = await RoutesUsageDay.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: "after" });
      return Boolean(updated);
    }
    const updated = await RoutesUsageDay.findOneAndUpdate(
      { ...filter, count: { $lt: limit } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    return Boolean(updated);
  }
}

async function decrementMonth(sku: RouteSku, month: string) {
  await RoutesUsageMonth.updateOne({ sku, month, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function decrementUser(sku: RouteSku, month: string, userId: string) {
  await RoutesUsageUser.updateOne({ sku, month, userId, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function decrementTrip(sku: RouteSku, month: string, tripId: string) {
  await RoutesUsageTrip.updateOne({ sku, month, tripId, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function decrementDay(sku: RouteSku, day: string, scope: "user" | "trip" | "ip", key: string) {
  await RoutesUsageDay.updateOne({ sku, day, scope, key, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

function consumeRateLimitMemory(input: {
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
}): RoutesUsageDecision {
  const checks = [
    [`user:${input.userId}`, input.settings.ratePerUser],
    [`trip:${input.tripId}`, input.settings.ratePerTrip],
    [`ip:${input.ipKey}`, input.settings.ratePerIp],
  ] as const;

  for (const [key, limit] of checks) {
    const current = memory.rates.get(key);
    const expired = !current || current.expiresAt <= input.now.getTime();
    const count = expired ? 1 : current.count + 1;
    if (count > limit) {
      return "rate_limited";
    }
    memory.rates.set(key, {
      count,
      expiresAt: expired ? input.now.getTime() + input.settings.rateWindowMs : current.expiresAt,
    });
  }
  return "allowed";
}

function acquireLockMemory(key: string, now: Date, ttlMs: number): RoutesLockResult {
  const current = memory.locks.get(key);
  if (current && current.expiresAt > now.getTime()) {
    return { ok: false, decision: "duplicate" };
  }
  const ownerId = randomUUID();
  memory.locks.set(key, { ownerId, expiresAt: now.getTime() + ttlMs });
  return { ok: true, ownerId };
}

function consumeSkuMemory(input: {
  sku: RouteSku;
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
  settings: RoutesSettings;
}): RoutesUsageDecision {
  const month = pacificMonthKey(input.now);
  const day = pacificDayKey(input.now);
  const monthKey = `${input.sku}:${month}`;
  const monthLimit = monthLimitFor(input.sku, input.settings);
  const current = memory.months.get(monthKey) ?? { count: 0, alertLevel: 0 };
  if (current.count >= monthLimit) {
    return "limited";
  }

  const dayLimits = [
    [`${input.sku}:${day}:user:${input.userId}`, input.sku === "computeRoutes" ? input.settings.userDay : null],
    [`${input.sku}:${day}:trip:${input.tripId}`, input.sku === "computeRoutes" ? input.settings.tripDay : null],
    [`${input.sku}:${day}:ip:${input.ipKey}`, input.sku === "computeRoutes" ? input.settings.ipDay : null],
  ] as const;

  for (const [key, limit] of dayLimits) {
    if (limit !== null && (memory.days.get(key) ?? 0) >= limit) {
      return "limited";
    }
  }

  const nextCount = current.count + 1;
  const warnAt = Math.ceil((monthLimit * input.settings.alertWarnPercent) / 100);
  const criticalAt = Math.ceil((monthLimit * input.settings.alertCriticalPercent) / 100);
  const nextLevel = nextCount >= criticalAt ? 95 : nextCount >= warnAt ? 80 : current.alertLevel;
  memory.months.set(monthKey, { count: nextCount, alertLevel: Math.max(current.alertLevel, nextLevel) });
  if (nextLevel > current.alertLevel) {
    notifyRoutesQuotaAlert({
      sku: input.sku,
      month,
      count: nextCount,
      limit: monthLimit,
      level: nextLevel === 95 ? 95 : 80,
    });
  }

  bump(memory.users, `${input.sku}:${month}:${input.userId}`);
  bump(memory.trips, `${input.sku}:${month}:${input.tripId}`);
  for (const [key] of dayLimits) {
    bump(memory.days, key);
  }
  return "allowed";
}

function releaseSkuMemory(input: {
  sku: RouteSku;
  userId: string;
  tripId: string;
  ipKey: string;
  now: Date;
}) {
  const month = pacificMonthKey(input.now);
  const day = pacificDayKey(input.now);
  const monthKey = `${input.sku}:${month}`;
  const current = memory.months.get(monthKey);
  if (current && current.count > 0) {
    memory.months.set(monthKey, { ...current, count: current.count - 1 });
  }
  dec(memory.users, `${input.sku}:${month}:${input.userId}`);
  dec(memory.trips, `${input.sku}:${month}:${input.tripId}`);
  dec(memory.days, `${input.sku}:${day}:user:${input.userId}`);
  dec(memory.days, `${input.sku}:${day}:trip:${input.tripId}`);
  dec(memory.days, `${input.sku}:${day}:ip:${input.ipKey}`);
}

function readAveragesMemory(sku: RouteSku, month: string) {
  const total = memory.months.get(`${sku}:${month}`)?.count ?? 0;
  const users = [...memory.users.entries()].filter(([key, count]) => key.startsWith(`${sku}:${month}:`) && count > 0).length;
  const trips = [...memory.trips.entries()].filter(([key, count]) => key.startsWith(`${sku}:${month}:`) && count > 0).length;
  return {
    perUser: users === 0 ? 0 : total / users,
    perTrip: trips === 0 ? 0 : total / trips,
  };
}

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function dec(map: Map<string, number>, key: string) {
  const current = map.get(key) ?? 0;
  if (current > 0) {
    map.set(key, current - 1);
  }
}

function monthLimitFor(sku: RouteSku, settings: RoutesSettings) {
  if (sku === "placeDetails") {
    return settings.placeDetailsPerSiteMonth;
  }
  if (sku === "timeZone") {
    return settings.timeZonePerSiteMonth;
  }
  return settings.computeRoutesPerSiteMonth;
}

function readSettings() {
  const loaded = readRoutesSettings();
  return loaded.ok ? loaded.settings : null;
}

function isDuplicateKeyError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === 11000;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש בחישובי הגעה זמין רק בצד השרת.");
  }
}
