import mongoose, { type Model, type Types } from "mongoose";

export type ItinerarySourceData = {
  url: string;
  title: string | null;
};

export type ItineraryData = {
  userId: Types.ObjectId;
  tripId: Types.ObjectId;
  rawJson: string;
  sources: ItinerarySourceData[];
  createdAt: Date;
  updatedAt: Date;
};

const sourceSchema = new mongoose.Schema<ItinerarySourceData>(
  {
    url: { type: String, required: true, trim: true },
    title: { type: String, default: null },
  },
  { _id: false },
);

const itinerarySchema = new mongoose.Schema<ItineraryData>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: "Trip", required: true },
    rawJson: { type: String, required: true },
    sources: { type: [sourceSchema], required: true },
  },
  { timestamps: true, collection: "itineraries" },
);

itinerarySchema.index({ tripId: 1 }, { unique: true });
itinerarySchema.index({ userId: 1, tripId: 1 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל המסלול זמין רק בצד השרת.");
  }
}

function itineraryModel() {
  assertServerOnly();
  const existing = mongoose.models.Itinerary as Model<ItineraryData> | undefined;
  if (existing && !existing.schema.path("tripId")) {
    mongoose.deleteModel("Itinerary");
  } else if (existing) {
    return existing;
  }

  return mongoose.model<ItineraryData>("Itinerary", itinerarySchema);
}

export const Itinerary = itineraryModel();
