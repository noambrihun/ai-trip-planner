import mongoose, { type Model, type Types } from "mongoose";

export const emailTokenPurposes = ["verify-email", "reset-password"] as const;

export type EmailTokenPurpose = (typeof emailTokenPurposes)[number];

export type EmailTokenData = {
  tokenHash: string;
  userId: Types.ObjectId;
  purpose: EmailTokenPurpose;
  expiresAt: Date;
  usedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const emailTokenSchema = new mongoose.Schema<EmailTokenData>(
  {
    tokenHash: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },
    purpose: { type: String, required: true, enum: emailTokenPurposes },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true, collection: "email_tokens" },
);

emailTokenSchema.index({ tokenHash: 1 }, { unique: true });
emailTokenSchema.index(
  { userId: 1, purpose: 1 },
  { unique: true, partialFilterExpression: { usedAt: null } },
);
emailTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("אסימוני האימייל זמינים רק בצד השרת.");
  }
}

function emailTokenModel() {
  assertServerOnly();
  const existing = mongoose.models.EmailToken as Model<EmailTokenData> | undefined;
  if (existing && !existing.schema.path("purpose")) {
    mongoose.deleteModel("EmailToken");
  } else if (existing) {
    return existing;
  }

  return mongoose.model<EmailTokenData>("EmailToken", emailTokenSchema);
}

export const EmailToken = emailTokenModel();
