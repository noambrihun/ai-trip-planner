import mongoose, { type Model, type Types } from "mongoose";

export type SessionData = {
  tokenHash: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const sessionSchema = new mongoose.Schema<SessionData>(
  {
    tokenHash: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל הסשן זמין רק בצד השרת.");
  }
}

function sessionModel() {
  assertServerOnly();
  const existing = mongoose.models.Session as Model<SessionData> | undefined;
  if (existing) {
    return existing;
  }

  return mongoose.model<SessionData>("Session", sessionSchema);
}

export const Session = sessionModel();
