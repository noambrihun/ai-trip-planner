import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongodb";
import { EmailToken, type EmailTokenPurpose } from "@/lib/models/EmailToken";

const verifyTtlMs = 24 * 60 * 60 * 1000;
const resetTtlMs = 60 * 60 * 1000;

export type IssuedEmailToken = {
  id: string;
  token: string;
};

export type ConsumeEmailTokenResult = "consumed" | "invalid" | "failed";

let emailTokenIndexesReady: Promise<void> | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("אסימוני האימייל זמינים רק בצד השרת.");
  }
}

export async function issueEmailToken(
  userId: string,
  purpose: EmailTokenPurpose,
): Promise<IssuedEmailToken | null> {
  assertServerOnly();
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return null;
  }

  return writeEmailToken(userId, purpose, false);
}

export async function balanceEmailTokenWrite(purpose: EmailTokenPurpose) {
  assertServerOnly();
  await writeEmailToken(new mongoose.Types.ObjectId().toHexString(), purpose, true);
}

async function writeEmailToken(
  userId: string,
  purpose: EmailTokenPurpose,
  discard: boolean,
): Promise<IssuedEmailToken | null> {
  await connectDB();
  await ensureEmailTokenIndexes();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + (purpose === "verify-email" ? verifyTtlMs : resetTtlMs));
    const dbSession = await mongoose.startSession();
    try {
      let createdId = "";
      await dbSession.withTransaction(async () => {
        await EmailToken.updateMany(
          { userId, purpose, usedAt: null },
          { $set: { usedAt: new Date() } },
          { session: dbSession },
        );
        const created = new EmailToken({
          tokenHash,
          userId,
          purpose,
          expiresAt,
        });
        await created.save({ session: dbSession });
        if (discard) {
          await EmailToken.deleteOne({ _id: created._id }).session(dbSession);
          return;
        }
        createdId = created.id;
      });
      if (!discard && createdId) {
        return { id: createdId, token };
      }
      if (discard) {
        return null;
      }
    } catch (error) {
      if (attempt === 0 && isDuplicateKeyError(error)) {
        continue;
      }
      return null;
    } finally {
      await dbSession.endSession();
    }
  }

  return null;
}

export async function consumeEmailToken(
  token: string,
  purpose: EmailTokenPurpose,
  apply: (userId: string, dbSession: mongoose.ClientSession) => Promise<void>,
): Promise<ConsumeEmailTokenResult> {
  assertServerOnly();
  if (!token) {
    return "invalid";
  }

  await connectDB();
  await ensureEmailTokenIndexes();
  const dbSession = await mongoose.startSession();
  let rejected = false;
  try {
    await dbSession.withTransaction(async () => {
      const claimed = await EmailToken.findOneAndUpdate(
        {
          tokenHash: hashToken(token),
          purpose,
          usedAt: null,
          expiresAt: { $gt: new Date() },
        },
        { $set: { usedAt: new Date() } },
        { returnDocument: "before", session: dbSession },
      );
      if (!claimed) {
        rejected = true;
        throw new Error("token-rejected");
      }
      await apply(String(claimed.userId), dbSession);
    });
    return "consumed";
  } catch {
    return rejected ? "invalid" : "failed";
  } finally {
    await dbSession.endSession();
  }
}

export async function deleteEmailTokenById(id: string) {
  assertServerOnly();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return false;
  }

  try {
    await connectDB();
    const deleted = await EmailToken.findByIdAndDelete(id);
    return deleted !== null;
  } catch {
    return false;
  }
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function ensureEmailTokenIndexes() {
  emailTokenIndexesReady ??= EmailToken.createIndexes().then(() => undefined);
  return emailTokenIndexesReady;
}

function isDuplicateKeyError(error: unknown) {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3 || seen.has(value)) {
      return;
    }
    seen.add(value);
    const record = value as { cause?: unknown };
    visit(record.cause, depth + 1);
  };
  visit(error, 0);
  for (const value of seen) {
    if (typeof value === "object" && value !== null && "code" in value) {
      if ((value as { code?: unknown }).code === 11000) {
        return true;
      }
    }
  }
  return false;
}
