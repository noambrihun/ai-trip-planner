import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import { Session } from "@/lib/models/Session";
import { User } from "@/lib/models/User";

const sessionTtlMs = 14 * 24 * 60 * 60 * 1000;

export type CurrentViewer = {
  userId: string;
  username: string;
  emailVerified: boolean;
};

let sessionIndexesReady: Promise<void> | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("סשנים זמינים רק בצד השרת.");
  }
}

export async function createSession(userId: string) {
  assertServerOnly();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + sessionTtlMs);

  await connectDB();
  await ensureSessionIndexes();
  const created = await Session.create({
    tokenHash,
    userId: new mongoose.Types.ObjectId(userId),
    expiresAt,
  });

  return { id: created.id, token, expiresAt };
}

export async function readSessionByToken(token: string): Promise<CurrentViewer | null> {
  assertServerOnly();
  if (!token) {
    return null;
  }

  try {
    await connectDB();
    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    });
    if (!session) {
      return null;
    }

    const user = await User.findById(session.userId).select("username emailVerifiedAt");
    if (!user) {
      return null;
    }

    return {
      userId: user.id,
      username: user.username,
      emailVerified: user.emailVerifiedAt instanceof Date,
    };
  } catch {
    return null;
  }
}

export async function revokeSessionByToken(token: string) {
  assertServerOnly();
  if (!token) {
    return false;
  }

  try {
    await connectDB();
    const deleted = await Session.deleteOne({ tokenHash: hashToken(token) });
    return deleted.deletedCount === 1;
  } catch {
    return false;
  }
}

export async function deleteSessionsForUser(
  userId: string,
  dbSession?: mongoose.ClientSession,
) {
  assertServerOnly();
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return 0;
  }

  const query = Session.deleteMany({ userId });
  if (dbSession) {
    query.session(dbSession);
  }
  const deleted = await query;
  return deleted.deletedCount ?? 0;
}

export async function deleteSessionById(id: string) {
  assertServerOnly();
  if (!id) {
    return false;
  }

  try {
    await connectDB();
    const deleted = await Session.findByIdAndDelete(id);
    return deleted !== null;
  } catch {
    return false;
  }
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function ensureSessionIndexes() {
  sessionIndexesReady ??= Session.createIndexes().then(() => undefined);
  return sessionIndexesReady;
}
