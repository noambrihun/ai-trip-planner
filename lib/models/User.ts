import mongoose, { type Model } from "mongoose";

export type UserData = {
  username: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const userSchema = new mongoose.Schema<UserData>(
  {
    username: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    passwordSalt: { type: String, required: true, select: false },
    emailVerifiedAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("מודל המשתמש זמין רק בצד השרת.");
  }
}

function userModel() {
  assertServerOnly();
  const existing = mongoose.models.User as Model<UserData> | undefined;
  if (existing && !existing.schema.path("emailVerifiedAt")) {
    mongoose.deleteModel("User");
  } else if (existing) {
    return existing;
  }

  return mongoose.model<UserData>("User", userSchema);
}

export const User = userModel();
