import {
  consumeMapRateLimit,
  memoryMapUsageStore,
  recordMapUsage,
  resetMemoryMapUsage,
  setMemoryExternalPlaceDetails,
} from "../lib/google-maps/map-usage.ts";
import { pacificMonthKey } from "../lib/google-maps/routes-usage.ts";
import { jerusalemMonthKey } from "../lib/db/ai-usage.ts";

resetMemoryMapUsage();
const now = new Date("2026-12-30T12:00:00Z");
const month = pacificMonthKey(now);

const firstRate = await consumeMapRateLimit(
  { userId: "user-a", ipKey: "ip-a", now },
  memoryMapUsageStore,
);

for (let index = 0; index < 29; index += 1) {
  await consumeMapRateLimit({ userId: "user-a", ipKey: "ip-a", now }, memoryMapUsageStore);
}
const limited = await consumeMapRateLimit(
  { userId: "user-a", ipKey: "ip-a", now },
  memoryMapUsageStore,
);

resetMemoryMapUsage();
const alerts: string[] = [];
const originalWarn = console.warn;
console.warn = (message?: unknown) => {
  alerts.push(String(message ?? ""));
};

setMemoryExternalPlaceDetails({
  placesMonth: jerusalemMonthKey(now),
  placesCount: 7_999,
  routesMonth: month,
  routesCount: 0,
});
await recordMapUsage("placeDetails", { now, store: memoryMapUsageStore });
const afterWarn = [...alerts];

setMemoryExternalPlaceDetails({
  placesMonth: jerusalemMonthKey(now),
  placesCount: 9_498,
  routesMonth: month,
  routesCount: 0,
});
await recordMapUsage("placeDetails", { now, store: memoryMapUsageStore });
const afterCritical = [...alerts];

for (let index = 0; index < 20; index += 1) {
  await recordMapUsage("mapLoads", { now, store: memoryMapUsageStore });
}
const loadsCount = await memoryMapUsageStore.readMonthCount("mapLoads", month);

console.warn = originalWarn;

const report = {
  rateAllowed: firstRate === "allowed",
  rateLimited: limited === "rate_limited",
  combinedWarn: afterWarn.some((item) => item.includes("placeDetailsCombined") && item.includes("80%")),
  combinedCritical: afterCritical.some(
    (item) => item.includes("placeDetailsCombined") && item.includes("95%"),
  ),
  noHardMonthlyCap: loadsCount === 20,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
