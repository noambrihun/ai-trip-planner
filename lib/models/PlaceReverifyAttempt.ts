import mongoose, { type Model } from "mongoose";

export type PlaceReverifyAttemptData = {
  tripId: string;
  userId: string;
  date: string;
  attemptedAt: Date;
};

const schema = new mongoose.Schema<PlaceReverifyAttemptData>(
  {
    tripId: { type: String, required: true },
    userId: { type: String, required: true },
    date: { type: String, required: true },
    attemptedAt: { type: Date, required: true },
  },
  { collection: "place_reverify_attempts" },
);
schema.index({ tripId: 1, date: 1 }, { unique: true });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מעקב אימות המקומות זמין רק בצד השרת.");
  }
}

function modelFor() {
  assertServerOnly();
  const existing = mongoose.models.PlaceReverifyAttempt as Model<PlaceReverifyAttemptData> | undefined;
  return existing ?? mongoose.model<PlaceReverifyAttemptData>("PlaceReverifyAttempt", schema);
}

export const PlaceReverifyAttempt = modelFor();
