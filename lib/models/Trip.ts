import mongoose, { type Model, type Types } from "mongoose";

const cityCodePattern = /^[A-Za-z]{3}$/;

export type TripData = {
  destination: string;
  origin: string;
  originCityCode: string;
  destinationCityCode: string;
  departureDate: Date;
  returnDate: Date;
  travelers: number;
  budget: number;
  userId?: Types.ObjectId;
  dedupeKey?: string;
  createdAt: Date;
  updatedAt: Date;
};

const tripSchema = new mongoose.Schema<TripData>(
  {
    destination: { type: String, required: true, trim: true },
    origin: { type: String, required: true, trim: true },
    originCityCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: cityCodePattern,
    },
    destinationCityCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: cityCodePattern,
    },
    departureDate: { type: Date, required: true },
    returnDate: { type: Date, required: true },
    travelers: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    budget: { type: Number, required: true, min: 1 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    dedupeKey: { type: String },
  },
  { timestamps: true },
);

tripSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });
tripSchema.index({ userId: 1, createdAt: -1 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל הטיול זמין רק בצד השרת.");
  }
}

function tripModel() {
  assertServerOnly();
  const existing = mongoose.models.Trip as Model<TripData> | undefined;
  if (existing && !existing.schema.path("userId")) {
    mongoose.deleteModel("Trip");
  } else if (existing) {
    return existing;
  }

  return mongoose.model<TripData>("Trip", tripSchema);
}

export const Trip = tripModel();
