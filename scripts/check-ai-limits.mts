import mongoose from "mongoose";
import {
  budgetCentsFor,
  conservativeChargeCents,
  estimateUsageCents,
  reservationCentsFor,
} from "../lib/ai/itinerary-cost.ts";
import { readItinerarySettings, type ItinerarySettings } from "../lib/ai/itinerary-settings.ts";
import {
  budgetLimitMessage,
  chargeUnknownItineraryUsage,
  dailyLimitMessage,
  deleteAiUsageDayByKey,
  deleteAiUsageEventsByRequestIds,
  deleteAiUsageMonthByKey,
  duplicateRequestMessage,
  jerusalemDayKey,
  jerusalemMonthKey,
  markItineraryUsageSent,
  monthlyLimitMessage,
  releaseItineraryUsage,
  reserveItineraryUsage,
  settleItineraryUsage,
} from "../lib/db/ai-usage.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { AiUsageDay, AiUsageEvent, AiUsageMonth } from "../lib/models/AiUsage.ts";

const requestIds: string[] = [];
const dayKeys: Array<{ scope: "user" | "ip"; key: string; day: string }> = [];
const monthKeys = ["2099-06", "2099-07"];
const dayStamp = crypto.randomUUID();

const juneNow = new Date("2099-06-15T12:00:00.000Z");
const juneNextDay = new Date("2099-06-16T12:00:00.000Z");
const julyNow = new Date("2099-07-01T12:00:00.000Z");

function rememberRequest(requestId: string) {
  if (!requestIds.includes(requestId)) {
    requestIds.push(requestId);
  }
}

function rememberDay(scope: "user" | "ip", key: string, day: string) {
  if (!dayKeys.some((item) => item.scope === scope && item.key === key && item.day === day)) {
    dayKeys.push({ scope, key, day });
  }
}

function nextRequestId(prefix: string) {
  const requestId = `${prefix}-${crypto.randomUUID()}`;
  rememberRequest(requestId);
  return requestId;
}

function userKey(name: string) {
  return `test-user-${dayStamp}-${name}`;
}

function ipKey(name: string) {
  return `test-ip-${dayStamp}-${name}`;
}

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@");
}

async function cleanupIsolatedMonths() {
  await AiUsageEvent.deleteMany({ month: { $in: monthKeys } });
  await AiUsageMonth.deleteMany({ month: { $in: monthKeys } });
  await AiUsageDay.deleteMany({ day: { $regex: "^2099-0[67]-" } });
}

async function reserve(
  userId: string,
  ip: string,
  requestId: string,
  now: Date,
  settings: ItinerarySettings,
) {
  rememberDay("user", userId, jerusalemDayKey(now));
  rememberDay("ip", ip, jerusalemDayKey(now));
  return reserveItineraryUsage({ userId, ipKey: ip, requestId, now, settings });
}

try {
  await connectDB();
  await cleanupIsolatedMonths();

  const loaded = readItinerarySettings();
  if (!loaded.ok) {
    throw new Error(loaded.message);
  }
  const settings = loaded.settings;
  const reservedCents = reservationCentsFor(settings);
  const dailySettings: ItinerarySettings = {
    ...settings,
    maxPerMonth: Math.max(settings.maxPerMonth, settings.maxPerUserDay + 5),
    monthlyBudgetUsd: Math.max(
      settings.monthlyBudgetUsd,
      settings.reservationUsd * (settings.maxPerUserDay + 5),
    ),
  };

  const underUser = userKey("under");
  const underIp = ipKey("under");
  const underId = nextRequestId("under");
  const under = await reserve(underUser, underIp, underId, juneNow, settings);
  const monthAfterUnder = await AiUsageMonth.findOne({ month: "2099-06" });

  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const dailyUser = userKey("daily");
  const dailyIp = ipKey("daily");
  const dailyResults = [];
  for (let index = 0; index < dailySettings.maxPerUserDay; index += 1) {
    dailyResults.push(
      await reserve(dailyUser, dailyIp, nextRequestId(`daily-${index}`), juneNow, dailySettings),
    );
  }
  const dailyBlocked = await reserve(
    dailyUser,
    dailyIp,
    nextRequestId("daily-block"),
    juneNow,
    dailySettings,
  );
  const monthAfterDailyBlock = await AiUsageMonth.findOne({ month: "2099-06" });

  const monthlySettings: ItinerarySettings = {
    ...settings,
    maxPerMonth: 3,
    maxPerUserDay: 5,
    maxPerIpDay: 8,
    monthlyBudgetUsd: 5,
  };
  const monthlyUsers = [userKey("m1"), userKey("m2"), userKey("m3"), userKey("m4")];
  const monthlyIps = [ipKey("m1"), ipKey("m2"), ipKey("m3"), ipKey("m4")];
  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const monthlyAllowed = [];
  for (let index = 0; index < 3; index += 1) {
    monthlyAllowed.push(
      await reserve(
        monthlyUsers[index],
        monthlyIps[index],
        nextRequestId(`month-${index}`),
        juneNow,
        monthlySettings,
      ),
    );
  }
  const monthlyBlocked = await reserve(
    monthlyUsers[3],
    monthlyIps[3],
    nextRequestId("month-block"),
    juneNow,
    monthlySettings,
  );

  const budgetSettings: ItinerarySettings = {
    ...settings,
    monthlyBudgetUsd: settings.reservationUsd,
    maxPerMonth: 20,
  };
  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const budgetFirst = await reserve(
    userKey("budget-1"),
    ipKey("budget-1"),
    nextRequestId("budget-1"),
    juneNow,
    budgetSettings,
  );
  const budgetBlocked = await reserve(
    userKey("budget-2"),
    ipKey("budget-2"),
    nextRequestId("budget-2"),
    juneNow,
    budgetSettings,
  );

  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const parallelUser = userKey("parallel");
  const parallelIp = ipKey("parallel");
  const parallelDaily = await Promise.all(
    Array.from({ length: dailySettings.maxPerUserDay + 3 }, (_, index) =>
      reserve(parallelUser, parallelIp, nextRequestId(`parallel-${index}`), juneNow, dailySettings),
    ),
  );

  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const duplicateId = nextRequestId("dup");
  const duplicateUser = userKey("dup");
  const duplicateIp = ipKey("dup");
  const duplicatePair = await Promise.all([
    reserve(duplicateUser, duplicateIp, duplicateId, juneNow, settings),
    reserve(duplicateUser, duplicateIp, duplicateId, juneNow, settings),
  ]);
  const duplicateMonth = await AiUsageMonth.findOne({ month: "2099-06" });
  const duplicateEvents = await AiUsageEvent.countDocuments({ requestId: duplicateId });

  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: { $in: [jerusalemDayKey(juneNow), jerusalemDayKey(juneNextDay)] } });
  const rolloverUser = userKey("roll");
  const rolloverIp = ipKey("roll");
  for (let index = 0; index < dailySettings.maxPerUserDay; index += 1) {
    await reserve(rolloverUser, rolloverIp, nextRequestId(`roll-${index}`), juneNow, dailySettings);
  }
  const sameDayBlocked = await reserve(
    rolloverUser,
    rolloverIp,
    nextRequestId("roll-same"),
    juneNow,
    dailySettings,
  );
  const nextDayAllowed = await reserve(
    rolloverUser,
    rolloverIp,
    nextRequestId("roll-next"),
    juneNextDay,
    dailySettings,
  );

  const monthCapSettings: ItinerarySettings = {
    ...settings,
    maxPerMonth: 1,
    monthlyBudgetUsd: 5,
  };
  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  const juneLast = await reserve(
    userKey("june"),
    ipKey("june"),
    nextRequestId("june-last"),
    juneNow,
    monthCapSettings,
  );
  const juneBlocked = await reserve(
    userKey("june-2"),
    ipKey("june-2"),
    nextRequestId("june-block"),
    juneNow,
    monthCapSettings,
  );
  const julyAllowed = await reserve(
    userKey("july"),
    ipKey("july"),
    nextRequestId("july-open"),
    julyNow,
    monthCapSettings,
  );

  await deleteAiUsageMonthByKey("2099-06");
  await AiUsageEvent.deleteMany({ month: "2099-06" });
  await AiUsageDay.deleteMany({ day: jerusalemDayKey(juneNow) });
  const settleId = nextRequestId("settle");
  const settleReserved = await reserve(
    userKey("settle"),
    ipKey("settle"),
    settleId,
    juneNow,
    settings,
  );
  await markItineraryUsageSent(settleId);
  const usage = {
    inputTokens: 1000,
    outputTokens: 500,
    totalTokens: 1500,
    webSearchRequests: 1,
  };
  const settled = await settleItineraryUsage(settleId, usage, { settings });
  const settledAgain = await settleItineraryUsage(settleId, usage, { settings });
  const settleEvent = await AiUsageEvent.findOne({ requestId: settleId });
  const settleMonth = await AiUsageMonth.findOne({ month: "2099-06" });
  const expectedSettleCents = estimateUsageCents(usage, settings);

  const timeoutId = nextRequestId("timeout");
  const timeoutReserved = await reserve(
    userKey("timeout"),
    ipKey("timeout"),
    timeoutId,
    juneNow,
    settings,
  );
  await markItineraryUsageSent(timeoutId);
  const releasedAfterSend = await releaseItineraryUsage(timeoutId);
  const charged = await chargeUnknownItineraryUsage(timeoutId, { settings });
  const timeoutEvent = await AiUsageEvent.findOne({ requestId: timeoutId });
  const timeoutMonth = await AiUsageMonth.findOne({ month: "2099-06" });

  const missingUsageId = nextRequestId("missing");
  await reserve(userKey("missing"), ipKey("missing"), missingUsageId, juneNow, settings);
  await markItineraryUsageSent(missingUsageId);
  const missingSettled = await settleItineraryUsage(missingUsageId, null, { settings });

  const report = {
    underLimit: under.ok && monthAfterUnder?.count === 1 && monthAfterUnder.reservedCents === reservedCents,
    dailyLimit:
      dailyResults.every((result) => result.ok) &&
      !dailyBlocked.ok &&
      dailyBlocked.code === "daily" &&
      dailyBlocked.message === dailyLimitMessage,
    partialFailureKeepsMonth:
      monthAfterDailyBlock?.count === dailySettings.maxPerUserDay,
    monthlyLimit:
      monthlyAllowed.every((result) => result.ok) &&
      !monthlyBlocked.ok &&
      monthlyBlocked.code === "monthly" &&
      monthlyBlocked.message === monthlyLimitMessage,
    budgetLimit:
      budgetFirst.ok &&
      !budgetBlocked.ok &&
      budgetBlocked.code === "budget" &&
      budgetBlocked.message === budgetLimitMessage,
    parallelDaily:
      parallelDaily.filter((result) => result.ok).length === dailySettings.maxPerUserDay &&
      parallelDaily.filter((result) => !result.ok).length === 3,
    duplicateRequest:
      duplicatePair.filter((result) => result.ok).length === 1 &&
      duplicatePair.some((result) => !result.ok && result.code === "duplicate" && result.message === duplicateRequestMessage) &&
      duplicateMonth?.count === 1 &&
      duplicateEvents === 1,
    dayRollover: !sameDayBlocked.ok && sameDayBlocked.code === "daily" && nextDayAllowed.ok,
    monthRollover: juneLast.ok && !juneBlocked.ok && juneBlocked.code === "monthly" && julyAllowed.ok,
    settledUsage:
      settleReserved.ok &&
      settled.ok &&
      settled.spentCents === expectedSettleCents &&
      settledAgain.ok &&
      settledAgain.spentCents === expectedSettleCents &&
      settleEvent?.status === "settled" &&
      settleEvent.inputTokens === 1000 &&
      settleEvent.outputTokens === 500 &&
      settleEvent.webSearchRequests === 1 &&
      settleMonth?.reservedCents === 0 &&
      settleMonth.spentCents === expectedSettleCents &&
      settleMonth.count === 1,
    timeoutKeepsCharge:
      timeoutReserved.ok &&
      releasedAfterSend === false &&
      charged.ok &&
      charged.spentCents === reservedCents &&
      timeoutEvent?.status === "charged" &&
      timeoutMonth?.spentCents === expectedSettleCents + reservedCents &&
      conservativeChargeCents(null, settings, reservedCents) === reservedCents,
    missingUsageChargesReservation: missingSettled.ok && missingSettled.spentCents === reservedCents,
    conservativeReservation:
      reservedCents === Math.round(settings.reservationUsd * 100) &&
      budgetCentsFor(settings) === Math.round(settings.monthlyBudgetUsd * 100) &&
      reservedCents >= estimateUsageCents(
        {
          inputTokens: settings.promptTokenAllowance + settings.maxSearches * settings.searchContentTokens,
          outputTokens: settings.maxOutputTokens,
          totalTokens:
            settings.promptTokenAllowance +
            settings.maxSearches * settings.searchContentTokens +
            settings.maxOutputTokens,
          webSearchRequests: settings.maxSearches,
        },
        settings,
      ),
    isolatedMonth: jerusalemMonthKey(juneNow) === "2099-06" && jerusalemMonthKey(julyNow) === "2099-07",
  };

  console.log(JSON.stringify(report));
  if (Object.values(report).some((value) => value !== true)) {
    process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({ failed: true, message: redact(error instanceof Error ? error.message : error) }));
  process.exitCode = 1;
} finally {
  try {
    await deleteAiUsageEventsByRequestIds(requestIds);
    for (const month of monthKeys) {
      await deleteAiUsageMonthByKey(month);
    }
    for (const item of dayKeys) {
      await deleteAiUsageDayByKey(item.scope, item.key, item.day);
    }
    const leftoverEvents = await AiUsageEvent.countDocuments({ requestId: { $in: requestIds } });
    const leftoverMonths = await AiUsageMonth.countDocuments({ month: { $in: monthKeys } });
    console.log(
      JSON.stringify({
        removed: leftoverEvents === 0 && leftoverMonths === 0,
        requests: requestIds.length,
        months: monthKeys.length,
        days: dayKeys.length,
      }),
    );
    if (leftoverEvents !== 0 || leftoverMonths !== 0) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
