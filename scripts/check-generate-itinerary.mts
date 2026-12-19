import mongoose from "mongoose";
import { estimateUsageCents } from "../lib/ai/itinerary-cost.ts";
import { generateItineraryForUser } from "../lib/ai/generate-itinerary.ts";
import { demoItineraryJson, demoSources, demoTrip } from "../lib/ai/itinerary-demo.ts";
import { readItinerarySettings, type ItinerarySettings } from "../lib/ai/itinerary-settings.ts";
import {
  deleteAiUsageDayByKey,
  deleteAiUsageEventsByRequestIds,
  deleteAiUsageMonthByKey,
  jerusalemDayKey,
} from "../lib/db/ai-usage.ts";
import { deleteItineraryById, saveItineraryForUser } from "../lib/db/itineraries.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { deleteTripById, saveTrip, type NewTrip } from "../lib/db/trips.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { AiUsageEvent, AiUsageMonth } from "../lib/models/AiUsage.ts";
import { Itinerary } from "../lib/models/Itinerary.ts";
import { Trip } from "../lib/models/Trip.ts";
import { User } from "../lib/models/User.ts";

const userIds: string[] = [];
const tripIds: string[] = [];
const itineraryIds: string[] = [];
const requestIds: string[] = [];
const dayKeys: Array<{ scope: "user" | "ip"; key: string; day: string }> = [];
const monthKey = "2099-08";
const now = new Date("2099-08-15T12:00:00.000Z");
const password = `Gen-${crypto.randomUUID()}-pass`;
const testKey = "sk-test-local-only";
const previousKey = process.env.OPENAI_API_KEY;

function remember(list: string[], id: string) {
  if (!list.includes(id)) {
    list.push(id);
  }
}

function rememberDay(scope: "user" | "ip", key: string) {
  const day = jerusalemDayKey(now);
  if (!dayKeys.some((item) => item.scope === scope && item.key === key && item.day === day)) {
    dayKeys.push({ scope, key, day });
  }
}

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@")
    .replace(/sk-[A-Za-z0-9_-]+/g, "[key]");
}

function tripPayload(): NewTrip {
  return {
    destination: demoTrip.destination,
    origin: demoTrip.origin,
    originCityCode: "TLV",
    destinationCityCode: "ATH",
    departureDate: demoTrip.departureDate,
    returnDate: demoTrip.returnDate,
    travelers: demoTrip.travelers,
    budget: demoTrip.budget,
  };
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function modelBody(outputText: string) {
  return {
    id: "resp_test",
    object: "response",
    created_at: 1,
    status: "completed",
    error: null,
    incomplete_details: null,
    instructions: "הוראות",
    metadata: {},
    model: "gpt-6.1-terra",
    output: [
      {
        id: "ws_test",
        type: "web_search_call",
        status: "completed",
        action: {
          type: "search",
          queries: ["athens museum"],
          sources: [{ type: "url", url: demoSources[0].url }],
        },
      },
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text: outputText,
            annotations: [
              {
                type: "url_citation",
                url: demoSources[0].url,
                title: demoSources[0].title,
                start_index: 0,
                end_index: 4,
              },
            ],
          },
        ],
      },
    ],
    parallel_tool_calls: true,
    temperature: 1,
    tool_choice: "auto",
    tools: [],
    top_p: 1,
    output_text: outputText,
    usage: {
      input_tokens: 1200,
      output_tokens: 800,
      total_tokens: 2000,
      input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 0 },
    },
    tool_usage: {
      image_gen: {
        input_tokens: 0,
        input_tokens_details: { image_tokens: 0, text_tokens: 0 },
        output_tokens: 0,
        total_tokens: 0,
      },
      web_search: { num_requests: 2 },
    },
  };
}

function countingFetch(outputText: string, calls: { count: number }, delayMs = 0) {
  return async () => {
    calls.count += 1;
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return jsonResponse(modelBody(outputText));
  };
}

async function collectUsage(userId: string) {
  const events = await AiUsageEvent.find({ userId }).select("requestId");
  for (const event of events) {
    remember(requestIds, event.requestId);
  }
}

try {
  process.env.OPENAI_API_KEY = testKey;
  await connectDB();
  await AiUsageEvent.createIndexes();

  const loaded = readItinerarySettings();
  if (!loaded.ok) {
    throw new Error(loaded.message);
  }
  const settings = loaded.settings;

  const userA = await createUser({
    username: "בדיקת יצירה א",
    email: `generate-a-${crypto.randomUUID()}@example.com`,
    password,
  });
  const userB = await createUser({
    username: "בדיקת יצירה ב",
    email: `generate-b-${crypto.randomUUID()}@example.com`,
    password,
  });
  if (!userA.ok || !userB.ok) {
    throw new Error("יצירת משתמשי הבדיקה נכשלה.");
  }
  userIds.push(userA.id, userB.id);

  const tripA = await saveTrip(tripPayload(), `user:${userA.id}`, userA.id);
  const tripB = await saveTrip(
    { ...tripPayload(), destination: "רומא", destinationCityCode: "ROM" },
    `user:${userA.id}`,
    userA.id,
  );
  const tripQuota = await saveTrip(
    { ...tripPayload(), destination: "פריז", destinationCityCode: "PAR" },
    `user:${userA.id}`,
    userA.id,
  );
  const tripInvalid = await saveTrip(
    { ...tripPayload(), destination: "ברלין", destinationCityCode: "BER" },
    `user:${userA.id}`,
    userA.id,
  );
  const tripTimeout = await saveTrip(
    { ...tripPayload(), destination: "מדריד", destinationCityCode: "MAD" },
    `user:${userA.id}`,
    userA.id,
  );
  const tripParallel = await saveTrip(
    { ...tripPayload(), destination: "וינה", destinationCityCode: "VIE" },
    `user:${userA.id}`,
    userA.id,
  );
  if (!tripA.ok || !tripB.ok || !tripQuota.ok || !tripInvalid.ok || !tripTimeout.ok || !tripParallel.ok) {
    throw new Error("שמירת טיולי הבדיקה נכשלה.");
  }
  tripIds.push(tripA.id, tripB.id, tripQuota.id, tripInvalid.id, tripTimeout.id, tripParallel.id);

  const ipA = `generate-ip-${crypto.randomUUID()}`;
  rememberDay("user", userA.id);
  rememberDay("ip", ipA);

  const otherCalls = { count: 0 };
  const otherUser = await generateItineraryForUser({
    userId: userB.id,
    tripId: tripA.id,
    interests: ["museums"],
    ipKey: ipA,
    fetch: countingFetch(demoItineraryJson(), otherCalls),
    now,
    settings,
  });

  const missingCalls = { count: 0 };
  const missingInterests = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripA.id,
    interests: [],
    ipKey: ipA,
    fetch: countingFetch(demoItineraryJson(), missingCalls),
    now,
    settings,
  });

  const successCalls = { count: 0 };
  const created = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripA.id,
    interests: ["museums", "food"],
    ipKey: ipA,
    fetch: countingFetch(demoItineraryJson(), successCalls),
    now,
    settings,
  });
  const stored = await Itinerary.findOne({ tripId: tripA.id });
  if (stored) {
    remember(itineraryIds, stored.id);
  }
  await collectUsage(userA.id);
  const usageEvent = await AiUsageEvent.findOne({ tripId: tripA.id, status: "settled" });
  const expectedCents = estimateUsageCents(
    {
      inputTokens: 1200,
      outputTokens: 800,
      totalTokens: 2000,
      webSearchRequests: 2,
    },
    settings,
  );

  const reuseCalls = { count: 0 };
  const reused = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripA.id,
    interests: ["museums"],
    ipKey: ipA,
    fetch: countingFetch(demoItineraryJson(), reuseCalls),
    now,
    settings,
  });

  const quotaSettings: ItinerarySettings = { ...settings, maxPerUserDay: 1 };
  const quotaCalls = { count: 0 };
  const quotaBlocked = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripQuota.id,
    interests: ["food"],
    ipKey: ipA,
    fetch: countingFetch(demoItineraryJson(), quotaCalls),
    now,
    settings: quotaSettings,
  });

  const invalidCalls = { count: 0 };
  const invalid = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripInvalid.id,
    interests: ["food"],
    ipKey: ipA,
    fetch: countingFetch("{לא תקין", invalidCalls),
    now,
    settings,
  });
  const invalidStored = await Itinerary.countDocuments({ tripId: tripInvalid.id });
  await collectUsage(userA.id);
  const invalidEvent = await AiUsageEvent.findOne({ tripId: tripInvalid.id });

  const timeoutCalls = { count: 0 };
  const timedOut = await generateItineraryForUser({
    userId: userA.id,
    tripId: tripTimeout.id,
    interests: ["food"],
    ipKey: ipA,
    fetch: async () => {
      timeoutCalls.count += 1;
      const error = new Error("The operation was aborted");
      error.name = "AbortError";
      throw error;
    },
    now,
    settings,
  });
  await collectUsage(userA.id);
  const timeoutEvent = await AiUsageEvent.findOne({ tripId: tripTimeout.id });
  const timeoutMonth = await AiUsageMonth.findOne({ month: monthKey });

  const parallelCalls = { count: 0 };
  const parallelFetch = countingFetch(demoItineraryJson(), parallelCalls, 150);
  const parallel = await Promise.all([
    generateItineraryForUser({
      userId: userA.id,
      tripId: tripParallel.id,
      interests: ["culture"],
      ipKey: ipA,
      fetch: parallelFetch,
      now,
      settings,
    }),
    generateItineraryForUser({
      userId: userA.id,
      tripId: tripParallel.id,
      interests: ["culture"],
      ipKey: ipA,
      fetch: parallelFetch,
      now,
      settings,
    }),
  ]);
  const parallelStored = await Itinerary.find({ tripId: tripParallel.id });
  for (const document of parallelStored) {
    remember(itineraryIds, document.id);
  }
  await collectUsage(userA.id);

  const report = {
    otherUserBlocked: !otherUser.ok && otherUser.code === "not_found" && otherCalls.count === 0,
    interestsRequired:
      !missingInterests.ok &&
      missingInterests.code === "invalid" &&
      Boolean(missingInterests.fieldErrors?.interests?.length) &&
      missingCalls.count === 0,
    mockedCreate:
      created.ok &&
      created.reused === false &&
      created.itinerary.days.length === 2 &&
      successCalls.count === 1 &&
      stored !== null,
    reusedSaved: reused.ok && reused.reused === true && reuseCalls.count === 0,
    quotaBlocksBeforeModel:
      !quotaBlocked.ok && quotaBlocked.code === "daily" && quotaCalls.count === 0,
    invalidRejected:
      !invalid.ok &&
      invalid.code === "response" &&
      invalidCalls.count === 1 &&
      invalidStored === 0 &&
      invalidEvent?.status === "settled",
    timeoutKeepsCharge:
      !timedOut.ok &&
      timedOut.code === "timeout" &&
      timeoutCalls.count === 1 &&
      timeoutEvent?.status === "charged" &&
      (timeoutMonth?.spentCents ?? 0) >= (timeoutEvent?.reservedCents ?? 1),
    parallelSingleCreate:
      parallelCalls.count === 1 &&
      parallelStored.length === 1 &&
      parallel.filter((result) => result.ok).length >= 1 &&
      parallel.some((result) => result.ok || (!result.ok && result.code === "duplicate")),
    costMatchesUsage:
      usageEvent?.spentCents === expectedCents &&
      usageEvent.inputTokens === 1200 &&
      usageEvent.outputTokens === 800 &&
      usageEvent.webSearchRequests === 2,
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
    if (previousKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousKey;
    }

    const removed: boolean[] = [];
    for (const id of itineraryIds) {
      await deleteItineraryById(id);
      removed.push((await Itinerary.findById(id)) === null);
    }
    for (const id of tripIds) {
      await deleteTripById(id);
      removed.push((await Trip.findById(id)) === null);
    }
    await deleteAiUsageEventsByRequestIds(requestIds);
    await deleteAiUsageMonthByKey(monthKey);
    for (const item of dayKeys) {
      await deleteAiUsageDayByKey(item.scope, item.key, item.day);
    }
    for (const id of userIds) {
      await deleteUserById(id);
      removed.push((await User.findById(id)) === null);
    }
    const leftoverEvents = requestIds.length
      ? await AiUsageEvent.countDocuments({ requestId: { $in: requestIds } })
      : 0;
    console.log(
      JSON.stringify({
        removed: removed.every(Boolean) && leftoverEvents === 0,
        users: userIds.length,
        trips: tripIds.length,
        itineraries: itineraryIds.length,
        requests: requestIds.length,
      }),
    );
    if (!removed.every(Boolean) || leftoverEvents !== 0) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
