import { connectDB } from "@/lib/db/mongodb";
import { PlaceReverifyAttempt } from "@/lib/models/PlaceReverifyAttempt";

export const reverifyWindowMs = 24 * 60 * 60 * 1000;

export type PlaceReverifyLimitStore = {
  readAttempt(tripId: string, date: string): Promise<Date | null>;
  recordAttempt(input: { tripId: string; userId: string; date: string; now: Date }): Promise<void>;
};

const memoryAttempts = new Map<string, Date>();

export const memoryPlaceReverifyLimitStore: PlaceReverifyLimitStore = {
  async readAttempt(tripId, date) {
    return memoryAttempts.get(attemptKey(tripId, date)) ?? null;
  },
  async recordAttempt(input) {
    memoryAttempts.set(attemptKey(input.tripId, input.date), input.now);
  },
};

export function resetMemoryPlaceReverifyLimit() {
  memoryAttempts.clear();
}

export async function listEligibleReverifyDates(input: {
  tripId: string;
  dates: readonly string[];
  now?: Date;
  store?: PlaceReverifyLimitStore;
}) {
  const now = input.now ?? new Date();
  const store = input.store ?? mongoStore;
  const eligible: string[] = [];
  for (const date of input.dates) {
    const previous = await store.readAttempt(input.tripId, date);
    if (!previous || now.getTime() - previous.getTime() >= reverifyWindowMs) {
      eligible.push(date);
    }
  }
  return eligible;
}

export async function recordReverifyAttempts(input: {
  tripId: string;
  userId: string;
  dates: readonly string[];
  now?: Date;
  store?: PlaceReverifyLimitStore;
}) {
  const now = input.now ?? new Date();
  const store = input.store ?? mongoStore;
  for (const date of input.dates) {
    await store.recordAttempt({
      tripId: input.tripId,
      userId: input.userId,
      date,
      now,
    });
  }
}

const mongoStore: PlaceReverifyLimitStore = {
  async readAttempt(tripId, date) {
    await connectDB();
    const document = await PlaceReverifyAttempt.findOne({ tripId, date });
    return document?.attemptedAt ?? null;
  },
  async recordAttempt(input) {
    await connectDB();
    await PlaceReverifyAttempt.findOneAndUpdate(
      { tripId: input.tripId, date: input.date },
      {
        $set: {
          userId: input.userId,
          attemptedAt: input.now,
        },
      },
      { upsert: true },
    );
  },
};

function attemptKey(tripId: string, date: string) {
  return `${tripId}:${date}`;
}
