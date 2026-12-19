import { connectDB } from "@/lib/db/mongodb";
import {
  budgetCentsFor,
  conservativeChargeCents,
  reservationCentsFor,
} from "@/lib/ai/itinerary-cost";
import {
  invalidItinerarySettingsMessage,
  limitsForPlan,
  readItinerarySettings,
  type ItinerarySettings,
} from "@/lib/ai/itinerary-settings";
import type { ItineraryModelUsage } from "@/lib/ai/openai-responses";
import {
  AiUsageDay,
  AiUsageEvent,
  AiUsageMonth,
  type AiUsageEventData,
  type AiUsageEventStatus,
} from "@/lib/models/AiUsage";

export const dailyLimitMessage = "הגעתם למכסת יצירת המסלולים להיום. אפשר לנסות שוב מחר.";
export const monthlyLimitMessage =
  "מכסת יצירת המסלולים החודשית של האתר נוצלה. אפשר לנסות שוב בחודש הבא.";
export const budgetLimitMessage =
  "תקרת העלות החודשית ליצירת מסלולים נוצלה. אפשר לנסות שוב בחודש הבא.";
export const unavailableLimitMessage = "יצירת המסלול אינה זמינה כרגע. נסו שוב מאוחר יותר.";
export const duplicateRequestMessage = "יצירת המסלול כבר מתבצעת. המתינו לסיום.";

export type AiUsageLimitCode =
  | "daily"
  | "monthly"
  | "budget"
  | "ip"
  | "duplicate"
  | "settings"
  | "unavailable";

export type ReserveItineraryUsageResult =
  | { ok: true; requestId: string; reservedCents: number }
  | { ok: false; code: AiUsageLimitCode; message: string };

export type SettleItineraryUsageResult =
  | { ok: true; spentCents: number }
  | { ok: false; code: "unavailable" | "invalid"; message: string };

type UsageClock = {
  now?: Date;
  settings?: ItinerarySettings;
};

type MonthDecision = "allowed" | "monthly" | "budget" | "unavailable";
type DayDecision = "allowed" | "limited" | "unavailable";

const requestIdPattern = /^[A-Za-z0-9_-]{8,80}$/;
const waitAttempts = 40;
const waitMs = 50;
let usageIndexesReady: Promise<void> | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב השימוש ב-AI זמין רק בצד השרת.");
  }
}

export function jerusalemDayKey(now: Date) {
  return jerusalemDateKey(now);
}

export function jerusalemMonthKey(now: Date) {
  return jerusalemDateKey(now).slice(0, 7);
}

export async function reserveItineraryUsage(
  input: {
    userId: string;
    ipKey: string;
    requestId: string;
    tripId?: string;
  } & UsageClock,
): Promise<ReserveItineraryUsageResult> {
  assertServerOnly();
  const settings = readUsageSettings(input.settings);
  if (!settings.ok) {
    return settings;
  }
  if (!isUsageKey(input.userId) || !isUsageKey(input.ipKey) || !requestIdPattern.test(input.requestId)) {
    return unavailable();
  }
  if (input.tripId !== undefined && !isUsageKey(input.tripId)) {
    return unavailable();
  }

  const now = input.now ?? new Date();
  const day = jerusalemDayKey(now);
  const month = jerusalemMonthKey(now);
  const reservedCents = reservationCentsFor(settings.settings);

  try {
    await connectDB();
    await ensureUsageIndexes();
    await reclaimExpiredHolds(month, now, settings.settings);

    const claimed = await claimRequest({
      requestId: input.requestId,
      tripId: input.tripId,
      userId: input.userId,
      ipKey: input.ipKey,
      day,
      month,
      reservedCents,
      expiresAt: new Date(now.getTime() + settings.settings.requestTimeoutMs),
    });
    if (claimed !== "claimed") {
      return claimed;
    }

    const monthDecision = await reserveMonth(month, reservedCents, settings.settings);
    if (monthDecision !== "allowed") {
      await rejectClaim(input.requestId, monthDecision === "unavailable" ? "unavailable" : monthDecision);
      return decisionResult(monthDecision);
    }
    if (!(await markHold(input.requestId, "monthHeld"))) {
      await decrementMonthHold(month, reservedCents);
      await rejectClaim(input.requestId, "unavailable");
      return unavailable();
    }

    const userDecision = await reserveDay("user", input.userId, day, settings.settings.maxPerUserDay);
    if (userDecision !== "allowed") {
      await rollbackHolds(input.requestId);
      await rejectClaim(input.requestId, userDecision === "limited" ? "daily" : "unavailable");
      return userDecision === "limited" ? limited("daily", dailyLimitMessage) : unavailable();
    }
    if (!(await markHold(input.requestId, "userHeld"))) {
      await decrementDay("user", input.userId, day);
      await rollbackHolds(input.requestId);
      await rejectClaim(input.requestId, "unavailable");
      return unavailable();
    }

    const ipDecision = await reserveDay("ip", input.ipKey, day, settings.settings.maxPerIpDay);
    if (ipDecision !== "allowed") {
      await rollbackHolds(input.requestId);
      await rejectClaim(input.requestId, ipDecision === "limited" ? "ip" : "unavailable");
      return ipDecision === "limited" ? limited("ip", unavailableLimitMessage) : unavailable();
    }
    if (!(await markHold(input.requestId, "ipHeld"))) {
      await decrementDay("ip", input.ipKey, day);
      await rollbackHolds(input.requestId);
      await rejectClaim(input.requestId, "unavailable");
      return unavailable();
    }

    const reserved = await AiUsageEvent.findOneAndUpdate(
      { requestId: input.requestId, status: "claiming" },
      { $set: { status: "reserved" } },
      { returnDocument: "after" },
    );
    if (!reserved) {
      await rollbackHolds(input.requestId);
      await rejectClaim(input.requestId, "unavailable");
      return unavailable();
    }

    return { ok: true, requestId: input.requestId, reservedCents };
  } catch {
    await rollbackHolds(input.requestId).catch(() => undefined);
    await rejectClaim(input.requestId, "unavailable").catch(() => undefined);
    return unavailable();
  }
}

export async function markItineraryUsageSent(requestId: string): Promise<boolean> {
  assertServerOnly();
  if (!requestIdPattern.test(requestId)) {
    return false;
  }

  try {
    await connectDB();
    const updated = await AiUsageEvent.findOneAndUpdate(
      { requestId, status: "reserved" },
      { $set: { status: "sent" } },
      { returnDocument: "after" },
    );
    return updated !== null;
  } catch {
    return false;
  }
}

export async function settleItineraryUsage(
  requestId: string,
  usage: ItineraryModelUsage | null,
  options?: UsageClock,
): Promise<SettleItineraryUsageResult> {
  assertServerOnly();
  const settings = readUsageSettings(options?.settings);
  if (!settings.ok) {
    return { ok: false, code: "unavailable", message: settings.message };
  }
  if (!requestIdPattern.test(requestId)) {
    return { ok: false, code: "invalid", message: unavailableLimitMessage };
  }

  try {
    await connectDB();
    const current = await AiUsageEvent.findOne({ requestId });
    if (!current) {
      return { ok: false, code: "invalid", message: unavailableLimitMessage };
    }
    if (current.status === "settled" || current.status === "charged") {
      return { ok: true, spentCents: current.spentCents ?? current.reservedCents };
    }

    const claimed = await AiUsageEvent.findOneAndUpdate(
      { requestId, status: { $in: ["reserved", "sent"] } },
      { $set: { status: "settling" } },
      { returnDocument: "after" },
    );
    const event = claimed ?? (await AiUsageEvent.findOne({ requestId, status: "settling" }));
    if (!event) {
      return { ok: false, code: "invalid", message: unavailableLimitMessage };
    }

    const spentCents = conservativeChargeCents(usage, settings.settings, event.reservedCents);
    const monthLocked = await AiUsageEvent.findOneAndUpdate(
      { requestId, status: "settling", monthApplied: false },
      { $set: { monthApplied: true } },
      { returnDocument: "after" },
    );
    if (monthLocked) {
      const applied = await applyMonthCharge(event.month, event.reservedCents, spentCents);
      if (!applied) {
        await AiUsageEvent.updateOne(
          { requestId, status: "settling" },
          { $set: { monthApplied: false } },
        );
        return { ok: false, code: "unavailable", message: unavailableLimitMessage };
      }
    }

    await AiUsageEvent.updateOne(
      { requestId, status: "settling" },
      {
        $set: {
          status: "settled",
          spentCents,
          inputTokens: usage?.inputTokens ?? null,
          outputTokens: usage?.outputTokens ?? null,
          totalTokens: usage?.totalTokens ?? null,
          webSearchRequests: usage?.webSearchRequests ?? null,
          monthHeld: false,
        },
      },
    );
    return { ok: true, spentCents };
  } catch {
    return { ok: false, code: "unavailable", message: unavailableLimitMessage };
  }
}

export async function releaseItineraryUsage(requestId: string): Promise<boolean> {
  assertServerOnly();
  if (!requestIdPattern.test(requestId)) {
    return false;
  }

  try {
    await connectDB();
    const claimed = await AiUsageEvent.findOneAndUpdate(
      { requestId, status: { $in: ["claiming", "reserved"] } },
      { $set: { status: "releasing" } },
      { returnDocument: "after" },
    );
    if (!claimed) {
      const current = await AiUsageEvent.findOne({ requestId });
      return current?.status === "released";
    }

    const rolledBack = await rollbackHolds(requestId);
    if (!rolledBack) {
      return false;
    }
    await AiUsageEvent.updateOne({ requestId, status: "releasing" }, { $set: { status: "released" } });
    return true;
  } catch {
    return false;
  }
}

export async function chargeUnknownItineraryUsage(
  requestId: string,
  options?: UsageClock,
): Promise<SettleItineraryUsageResult> {
  assertServerOnly();
  const settings = readUsageSettings(options?.settings);
  if (!settings.ok) {
    return { ok: false, code: "unavailable", message: settings.message };
  }
  if (!requestIdPattern.test(requestId)) {
    return { ok: false, code: "invalid", message: unavailableLimitMessage };
  }

  try {
    await connectDB();
    const current = await AiUsageEvent.findOne({ requestId });
    if (!current) {
      return { ok: false, code: "invalid", message: unavailableLimitMessage };
    }
    if (current.status === "charged" || current.status === "settled") {
      return { ok: true, spentCents: current.spentCents ?? current.reservedCents };
    }
    if (current.status !== "sent" && current.status !== "charging") {
      return { ok: false, code: "invalid", message: unavailableLimitMessage };
    }

    const claimed =
      current.status === "charging"
        ? current
        : await AiUsageEvent.findOneAndUpdate(
            { requestId, status: "sent" },
            { $set: { status: "charging" } },
            { returnDocument: "after" },
          );
    if (!claimed) {
      return { ok: false, code: "unavailable", message: unavailableLimitMessage };
    }

    const monthLocked = await AiUsageEvent.findOneAndUpdate(
      { requestId, status: "charging", monthApplied: false },
      { $set: { monthApplied: true } },
      { returnDocument: "after" },
    );
    if (monthLocked) {
      const applied = await applyMonthCharge(claimed.month, claimed.reservedCents, claimed.reservedCents);
      if (!applied) {
        await AiUsageEvent.updateOne(
          { requestId, status: "charging" },
          { $set: { monthApplied: false } },
        );
        return { ok: false, code: "unavailable", message: unavailableLimitMessage };
      }
    }

    await AiUsageEvent.updateOne(
      { requestId, status: "charging" },
      {
        $set: {
          status: "charged",
          spentCents: claimed.reservedCents,
          monthHeld: false,
        },
      },
    );
    return { ok: true, spentCents: claimed.reservedCents };
  } catch {
    return { ok: false, code: "unavailable", message: unavailableLimitMessage };
  }
}

export async function deleteAiUsageEventsByRequestIds(requestIds: readonly string[]) {
  assertServerOnly();
  if (requestIds.length === 0) {
    return;
  }
  await connectDB();
  await AiUsageEvent.deleteMany({ requestId: { $in: [...requestIds] } });
}

export async function deleteAiUsageMonthByKey(month: string) {
  assertServerOnly();
  await connectDB();
  await AiUsageMonth.deleteOne({ month });
}

export async function deleteAiUsageDayByKey(scope: "user" | "ip", key: string, day: string) {
  assertServerOnly();
  await connectDB();
  await AiUsageDay.deleteOne({ scope, key, day });
}

function readUsageSettings(override?: ItinerarySettings) {
  if (override) {
    return { ok: true as const, settings: limitsForPlan(override.plan, override) };
  }

  const loaded = readItinerarySettings();
  if (!loaded.ok) {
    return {
      ok: false as const,
      code: "settings" as const,
      message: loaded.message || invalidItinerarySettingsMessage,
    };
  }
  return loaded;
}

async function claimRequest(input: {
  requestId: string;
  tripId?: string;
  userId: string;
  ipKey: string;
  day: string;
  month: string;
  reservedCents: number;
  expiresAt: Date;
}): Promise<"claimed" | ReserveItineraryUsageResult> {
  try {
    await AiUsageEvent.create({
      requestId: input.requestId,
      ...(input.tripId ? { tripId: input.tripId } : {}),
      userId: input.userId,
      ipKey: input.ipKey,
      day: input.day,
      month: input.month,
      status: "claiming",
      reservedCents: input.reservedCents,
      spentCents: null,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      webSearchRequests: null,
      monthHeld: false,
      userHeld: false,
      ipHeld: false,
      monthApplied: false,
      rejectCode: null,
      expiresAt: input.expiresAt,
    });
    return "claimed";
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      return unavailable();
    }
    if (isTripLockDuplicate(error)) {
      return limited("duplicate", duplicateRequestMessage);
    }
    return waitForExistingRequest(input.requestId);
  }
}

async function waitForExistingRequest(requestId: string): Promise<ReserveItineraryUsageResult> {
  for (let attempt = 0; attempt < waitAttempts; attempt += 1) {
    const event = await AiUsageEvent.findOne({ requestId });
    if (!event) {
      return unavailable();
    }
    if (event.status === "claiming" || event.status === "releasing" || event.status === "settling" || event.status === "charging") {
      await delay(waitMs);
      continue;
    }
    if (event.status === "rejected") {
      return rejectedResult(event.rejectCode);
    }
    return limited("duplicate", duplicateRequestMessage);
  }

  return limited("duplicate", duplicateRequestMessage);
}

async function reserveMonth(
  month: string,
  reservedCents: number,
  settings: ItinerarySettings,
): Promise<MonthDecision> {
  const budgetCents = budgetCentsFor(settings);
  if (reservedCents > budgetCents) {
    return "budget";
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const updated = await AiUsageMonth.findOneAndUpdate(
      {
        month,
        count: { $lt: settings.maxPerMonth },
        $expr: {
          $lte: [
            {
              $add: [
                { $ifNull: ["$spentCents", 0] },
                { $ifNull: ["$reservedCents", 0] },
                reservedCents,
              ],
            },
            budgetCents,
          ],
        },
      },
      { $inc: { count: 1, reservedCents } },
      { returnDocument: "after" },
    );
    if (updated) {
      return "allowed";
    }

    const existing = await AiUsageMonth.findOne({ month });
    if (!existing) {
      try {
        await AiUsageMonth.create({
          month,
          count: 1,
          reservedCents,
          spentCents: 0,
        });
        return "allowed";
      } catch (error) {
        if (!isDuplicateKeyError(error)) {
          return "unavailable";
        }
        continue;
      }
    }

    if (existing.spentCents + existing.reservedCents + reservedCents > budgetCents) {
      return "budget";
    }
    if (existing.count >= settings.maxPerMonth) {
      return "monthly";
    }
  }

  return "unavailable";
}

async function reserveDay(
  scope: "user" | "ip",
  key: string,
  day: string,
  limit: number,
): Promise<DayDecision> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const updated = await AiUsageDay.findOneAndUpdate(
      { scope, key, day, count: { $lt: limit } },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
    if (updated) {
      return "allowed";
    }

    const existing = await AiUsageDay.findOne({ scope, key, day });
    if (!existing) {
      try {
        await AiUsageDay.create({ scope, key, day, count: 1 });
        return "allowed";
      } catch (error) {
        if (!isDuplicateKeyError(error)) {
          return "unavailable";
        }
        continue;
      }
    }

    if (existing.count >= limit) {
      return "limited";
    }
  }

  return "unavailable";
}

async function applyMonthCharge(month: string, reservedCents: number, spentCents: number) {
  const updated = await AiUsageMonth.findOneAndUpdate(
    { month, reservedCents: { $gte: reservedCents } },
    { $inc: { reservedCents: -reservedCents, spentCents } },
    { returnDocument: "after" },
  );
  return updated !== null;
}

async function decrementMonthHold(month: string, reservedCents: number) {
  const updated = await AiUsageMonth.findOneAndUpdate(
    { month, count: { $gt: 0 }, reservedCents: { $gte: reservedCents } },
    { $inc: { count: -1, reservedCents: -reservedCents } },
    { returnDocument: "after" },
  );
  return updated !== null;
}

async function markHold(requestId: string, field: "monthHeld" | "userHeld" | "ipHeld") {
  const updated = await AiUsageEvent.findOneAndUpdate(
    { requestId, status: "claiming" },
    { $set: { [field]: true } },
    { returnDocument: "after" },
  );
  return updated !== null;
}

async function rollbackHolds(requestId: string) {
  const event = await AiUsageEvent.findOne({ requestId });
  if (!event) {
    return false;
  }

  if (event.ipHeld) {
    const released = await decrementDay("ip", event.ipKey, event.day);
    if (!released) {
      return false;
    }
    await AiUsageEvent.updateOne({ requestId }, { $set: { ipHeld: false } });
  }

  if (event.userHeld) {
    const released = await decrementDay("user", event.userId, event.day);
    if (!released) {
      return false;
    }
    await AiUsageEvent.updateOne({ requestId }, { $set: { userHeld: false } });
  }

  if (event.monthHeld && !event.monthApplied) {
    const released = await AiUsageMonth.findOneAndUpdate(
      { month: event.month, count: { $gt: 0 }, reservedCents: { $gte: event.reservedCents } },
      { $inc: { count: -1, reservedCents: -event.reservedCents } },
      { returnDocument: "after" },
    );
    if (!released) {
      return false;
    }
    await AiUsageEvent.updateOne({ requestId }, { $set: { monthHeld: false } });
  }

  return true;
}

async function decrementDay(scope: "user" | "ip", key: string, day: string) {
  const updated = await AiUsageDay.findOneAndUpdate(
    { scope, key, day, count: { $gt: 0 } },
    { $inc: { count: -1 } },
    { returnDocument: "after" },
  );
  return updated !== null;
}

async function rejectClaim(requestId: string, rejectCode: NonNullable<AiUsageEventData["rejectCode"]>) {
  await AiUsageEvent.updateOne(
    { requestId, status: { $in: ["claiming", "releasing"] } },
    { $set: { status: "rejected", rejectCode } },
  );
}

async function reclaimExpiredHolds(month: string, now: Date, settings: ItinerarySettings) {
  const expired = await AiUsageEvent.find({
    month,
    expiresAt: { $lte: now },
    status: { $in: ["claiming", "reserved", "releasing", "sent", "settling", "charging"] },
  }).limit(50);

  for (const event of expired) {
    if (event.status === "sent" || event.status === "settling" || event.status === "charging") {
      if (event.status === "settling") {
        await settleItineraryUsage(event.requestId, usageFromEvent(event), { settings, now });
      } else {
        await chargeUnknownItineraryUsage(event.requestId, { settings, now });
      }
      continue;
    }

    await releaseItineraryUsage(event.requestId);
  }
}

function usageFromEvent(event: AiUsageEventData): ItineraryModelUsage | null {
  if (
    event.inputTokens === null &&
    event.outputTokens === null &&
    event.totalTokens === null &&
    event.webSearchRequests === null
  ) {
    return null;
  }

  return {
    inputTokens: event.inputTokens ?? 0,
    outputTokens: event.outputTokens ?? 0,
    totalTokens: event.totalTokens ?? 0,
    webSearchRequests: event.webSearchRequests ?? 0,
  };
}

function jerusalemDateKey(now: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function isUsageKey(value: string) {
  return value.trim().length > 0 && value.length <= 128;
}

function decisionResult(decision: MonthDecision): ReserveItineraryUsageResult {
  if (decision === "budget") {
    return limited("budget", budgetLimitMessage);
  }
  if (decision === "monthly") {
    return limited("monthly", monthlyLimitMessage);
  }
  return unavailable();
}

function rejectedResult(code: AiUsageEventData["rejectCode"]): ReserveItineraryUsageResult {
  if (code === "daily") {
    return limited("daily", dailyLimitMessage);
  }
  if (code === "monthly") {
    return limited("monthly", monthlyLimitMessage);
  }
  if (code === "budget") {
    return limited("budget", budgetLimitMessage);
  }
  if (code === "ip") {
    return limited("ip", unavailableLimitMessage);
  }
  return unavailable();
}

function limited(code: AiUsageLimitCode, message: string): ReserveItineraryUsageResult {
  return { ok: false, code, message };
}

function unavailable(): ReserveItineraryUsageResult {
  return { ok: false, code: "unavailable", message: unavailableLimitMessage };
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function ensureUsageIndexes() {
  usageIndexesReady ??= Promise.all([
    AiUsageMonth.createIndexes(),
    AiUsageDay.createIndexes(),
    AiUsageEvent.createIndexes(),
  ]).then(() => undefined);
  return usageIndexesReady;
}

function isTripLockDuplicate(error: unknown) {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3 || seen.has(value)) {
      return;
    }
    seen.add(value);
    visit((value as { cause?: unknown }).cause, depth + 1);
  };
  visit(error, 0);

  for (const value of seen) {
    if (!value || typeof value !== "object") {
      continue;
    }
    const record = value as { keyPattern?: { tripId?: unknown }; keyValue?: { tripId?: unknown } };
    if (record.keyPattern?.tripId || record.keyValue?.tripId) {
      return true;
    }
  }

  return false;
}

function isDuplicateKeyError(error: unknown) {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3 || seen.has(value)) {
      return;
    }
    seen.add(value);
    const record = value as { cause?: unknown };
    visit(record.cause, depth + 1);
  };
  visit(error, 0);
  return [...seen].some(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      "code" in value &&
      (value as { code?: unknown }).code === 11000,
  );
}

export type { AiUsageEventStatus };
