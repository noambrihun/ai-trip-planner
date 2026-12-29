import mongoose, { type Model, type Types } from "mongoose";
import { placeMatchStatuses, type PlaceMatchStatus } from "@/lib/google-maps/place-types";

export type PlaceMatchData = {
  itineraryId: Types.ObjectId;
  userId: Types.ObjectId;
  tripId: Types.ObjectId;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
  placeId: string | null;
  matchStatus: PlaceMatchStatus;
  createdAt: Date;
  updatedAt: Date;
};

const placeMatchSchema = new mongoose.Schema<PlaceMatchData>(
  {
    itineraryId: { type: mongoose.Schema.Types.ObjectId, ref: "Itinerary", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: "Trip", required: true },
    date: { type: String, required: true },
    part: { type: String, required: true, enum: ["morning", "afternoon", "evening"] },
    index: { type: Number, required: true, min: 0 },
    placeId: { type: String, default: null },
    matchStatus: { type: String, required: true, enum: placeMatchStatuses },
  },
  { timestamps: true, collection: "place_matches" },
);

placeMatchSchema.index({ itineraryId: 1, date: 1, part: 1, index: 1 }, { unique: true });
placeMatchSchema.index({ userId: 1, tripId: 1 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("התאמות המקומות זמינות רק בצד השרת.");
  }
}

function placeMatchModel() {
  assertServerOnly();
  const existing = mongoose.models.PlaceMatch as Model<PlaceMatchData> | undefined;
  return existing ?? mongoose.model<PlaceMatchData>("PlaceMatch", placeMatchSchema);
}

export const PlaceMatch = placeMatchModel();
