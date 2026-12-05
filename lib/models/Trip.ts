import mongoose, { type Model } from "mongoose";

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
  },
  { timestamps: true },
);

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל הטיול זמין רק בצד השרת.");
  }
}

function tripModel() {
  assertServerOnly();
  const existing = mongoose.models.Trip as Model<TripData> | undefined;
  if (existing) {
    return existing;
  }

  return mongoose.model<TripData>("Trip", tripSchema);
}

export const Trip = tripModel();
