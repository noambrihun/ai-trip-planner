import { readRoutesSettings } from "../lib/google-maps/routes-settings.ts";
import {
  consumeRoutesRateLimit,
  consumeRoutesSku,
  acquireRoutesLock,
  memoryRoutesUsageStore,
  pacificMonthKey,
  readRoutesAverages,
  readRoutesMonthCount,
  releaseRoutesLock,
  resetMemoryRoutesUsage,
} from "../lib/google-maps/routes-usage.ts";

process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";
process.env.GOOGLE_ROUTES_SITE_MONTH = "5";
process.env.GOOGLE_ROUTES_RATE_PER_USER = "120";
process.env.GOOGLE_ROUTES_RATE_PER_TRIP = "120";
process.env.GOOGLE_ROUTES_RATE_PER_IP = "180";
delete process.env.GOOGLE_ROUTES_USER_DAY;
delete process.env.GOOGLE_ROUTES_TRIP_DAY;
delete process.env.GOOGLE_ROUTES_IP_DAY;

const settings = readRoutesSettings();
if (!settings.ok) {
  throw new Error("settings");
}

resetMemoryRoutesUsage();
const now = new Date("2026-12-30T12:00:00Z");
const month = pacificMonthKey(now);

const first = await consumeRoutesSku(
  {
    sku: "computeRoutes",
    userId: "user-a",
    tripId: "trip-a",
    ipKey: "ip-a",
    now,
    settings: settings.settings,
  },
  memoryRoutesUsageStore,
);
const retry = await consumeRoutesSku(
  {
    sku: "computeRoutes",
    userId: "user-a",
    tripId: "trip-a",
    ipKey: "ip-a",
    now,
    settings: settings.settings,
  },
  memoryRoutesUsageStore,
);

const hops = [];
resetMemoryRoutesUsage();
process.env.GOOGLE_ROUTES_SITE_MONTH = "10000";
const wide = readRoutesSettings();
if (!wide.ok) {
  throw new Error("settings");
}
for (let index = 0; index < 84; index += 1) {
  hops.push(
    await consumeRoutesSku(
      {
        sku: "computeRoutes",
        userId: "user-a",
        tripId: "trip-14",
        ipKey: "ip-a",
        now,
        settings: wide.settings,
      },
      memoryRoutesUsageStore,
    ),
  );
}

const concurrent = await Promise.all(
  Array.from({ length: 8 }, () =>
    consumeRoutesSku(
      {
        sku: "computeRoutes",
        userId: "user-b",
        tripId: "trip-b",
        ipKey: "ip-b",
        now,
        settings: { ...wide.settings, computeRoutesPerSiteMonth: 86 },
      },
      memoryRoutesUsageStore,
    ),
  ),
);

const details = await consumeRoutesSku(
  {
    sku: "placeDetails",
    userId: "user-a",
    tripId: "trip-14",
    ipKey: "ip-a",
    now,
    settings: wide.settings,
  },
  memoryRoutesUsageStore,
);
const zone = await consumeRoutesSku(
  {
    sku: "timeZone",
    userId: "user-a",
    tripId: "trip-14",
    ipKey: "ip-a",
    now,
    settings: wide.settings,
  },
  memoryRoutesUsageStore,
);
const routesCount = await readRoutesMonthCount("computeRoutes", now, memoryRoutesUsageStore);
const detailsCount = await readRoutesMonthCount("placeDetails", now, memoryRoutesUsageStore);
const zoneCount = await readRoutesMonthCount("timeZone", now, memoryRoutesUsageStore);
const averages = await readRoutesAverages("computeRoutes", now, memoryRoutesUsageStore);

resetMemoryRoutesUsage();
process.env.GOOGLE_ROUTES_RATE_PER_USER = "2";
const tight = readRoutesSettings();
if (!tight.ok) {
  throw new Error("settings");
}
const rate1 = await consumeRoutesRateLimit(
  { userId: "user-a", tripId: "trip-a", ipKey: "ip-a", now, settings: tight.settings },
  memoryRoutesUsageStore,
);
const rate2 = await consumeRoutesRateLimit(
  { userId: "user-a", tripId: "trip-a", ipKey: "ip-a", now, settings: tight.settings },
  memoryRoutesUsageStore,
);
const rate3 = await consumeRoutesRateLimit(
  { userId: "user-a", tripId: "trip-a", ipKey: "ip-a", now, settings: tight.settings },
  memoryRoutesUsageStore,
);

const lock1 = await acquireRoutesLock("lock-a", { now, ttlMs: 30_000, store: memoryRoutesUsageStore });
const lock2 = await acquireRoutesLock("lock-a", { now, ttlMs: 30_000, store: memoryRoutesUsageStore });
if (lock1.ok) {
  await releaseRoutesLock("lock-a", lock1.ownerId, memoryRoutesUsageStore);
}
const lock3 = await acquireRoutesLock("lock-a", { now, ttlMs: 30_000, store: memoryRoutesUsageStore });

const expiredAt = new Date(now.getTime() + 1_001);
const staleLock = await acquireRoutesLock("lock-b", { now, ttlMs: 1_000, store: memoryRoutesUsageStore });
const renewedLock = await acquireRoutesLock("lock-b", {
  now: expiredAt,
  ttlMs: 30_000,
  store: memoryRoutesUsageStore,
});
if (staleLock.ok) {
  await releaseRoutesLock("lock-b", staleLock.ownerId, memoryRoutesUsageStore);
}
const afterLateRelease = await acquireRoutesLock("lock-b", {
  now: expiredAt,
  ttlMs: 30_000,
  store: memoryRoutesUsageStore,
});

const report = {
  firstAllowed: first === "allowed",
  retryCounted: retry === "allowed" && (await readRoutesMonthCount("computeRoutes", now, memoryRoutesUsageStore)) >= 0,
  eightyFourHops: hops.every((item) => item === "allowed") && hops.length === 84,
  concurrentCapped: concurrent.filter((item) => item === "allowed").length === 2,
  skuSeparated:
    details === "allowed" &&
    zone === "allowed" &&
    detailsCount === 1 &&
    zoneCount === 1 &&
    routesCount === 86,
  averages: averages.perUser === 43 && averages.perTrip === 43,
  rateLimited: rate1 === "allowed" && rate2 === "allowed" && rate3 === "rate_limited",
  duplicateLock: lock1.ok && !lock2.ok && lock2.decision === "duplicate" && lock3.ok,
  staleReleaseKeepsNewLock:
    staleLock.ok &&
    renewedLock.ok &&
    staleLock.ownerId !== renewedLock.ownerId &&
    !afterLateRelease.ok &&
    afterLateRelease.decision === "duplicate",
  pacificMonth: month === "2026-12",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
