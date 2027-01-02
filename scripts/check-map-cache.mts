import {
  createMapDayCache,
  ensureSingleMap,
  loadMapDayOnce,
  markMapLoadCounted,
  readCachedMapDay,
  readMapDaySession,
  readMapLoadCounted,
  releaseMapDaySession,
  retainMapDaySession,
} from "../lib/itinerary/map-day-cache.ts";
import type { MapDayPlaces } from "../lib/itinerary/map-places.ts";

function day(date: string): MapDayPlaces {
  return { date, markers: [], activities: [], missingCount: 0, totalCount: 0 };
}

async function flushSessionRelease() {
  await Promise.resolve();
}

const cache = createMapDayCache();
let loads = 0;
const first = await loadMapDayOnce(cache, "2027-06-01", async () => {
  loads += 1;
  return day("2027-06-01");
});
const second = await loadMapDayOnce(cache, "2027-06-01", async () => {
  loads += 1;
  return day("2027-06-01");
});

let inflightLoads = 0;
const inflightCache = createMapDayCache();
let releaseSlow: ((value: MapDayPlaces) => void) | undefined;
const slow = () =>
  loadMapDayOnce(inflightCache, "2027-06-02", () => {
    inflightLoads += 1;
    return new Promise<MapDayPlaces>((resolve) => {
      releaseSlow = resolve;
    });
  });
const pendingLeft = slow();
const pendingRight = slow();
if (releaseSlow) {
  releaseSlow(day("2027-06-02"));
}
const [left, right] = await Promise.all([pendingLeft, pendingRight]);

let created = 0;
const map = ensureSingleMap(null, () => {
  created += 1;
  return { id: created };
});
const same = ensureSingleMap(map, () => {
  created += 1;
  return { id: created };
});

retainMapDaySession();
markMapLoadCounted();
const session = readMapDaySession();
releaseMapDaySession();
retainMapDaySession();
await flushSessionRelease();
const survivedRemount = readMapDaySession() === session && readMapLoadCounted() === true;
releaseMapDaySession();
await flushSessionRelease();

const report = {
  firstLoaded: first?.date === "2027-06-01",
  reusedWithoutReload: second?.date === "2027-06-01" && loads === 1,
  cached: readCachedMapDay(cache, "2027-06-01")?.date === "2027-06-01",
  inflightDeduped: inflightLoads === 1 && left?.date === "2027-06-02" && right?.date === "2027-06-02",
  singleMapInstance: created === 1 && same.id === 1,
  strictRemountKeepsSession: survivedRemount,
  sessionCleared: session !== null && readMapDaySession() === null && readMapLoadCounted() === false,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
