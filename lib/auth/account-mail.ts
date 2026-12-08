import { createHash } from "node:crypto";
import { consumeRateLimit, type LimitDecision } from "@/lib/db/rate-limit";
import { issueEmailToken } from "@/lib/db/email-tokens";
import { buildAuthLink, readTrustedAppOrigin } from "@/lib/email/app-origin";
import { authMailMode, sendAuthMail } from "@/lib/email/send-auth-mail";
import { connectDB } from "@/lib/db/mongodb";
import type { EmailTokenPurpose } from "@/lib/models/EmailToken";
import { User } from "@/lib/models/User";

const hourMs = 60 * 60 * 1000;

export async function limitAuthRequest(action: string, key: string, limit: number) {
  return consumeRateLimit(action, key, limit, hourMs);
}

export function hashAuthEmail(purpose: string, email: string) {
  return createHash("sha256").update(`${purpose}:${email}`).digest("hex");
}

export function mailIsReady() {
  return authMailMode() !== "unconfigured" && readTrustedAppOrigin() !== null;
}

export async function sendUserLink(userId: string, email: string, purpose: EmailTokenPurpose) {
  if (!mailIsReady()) {
    return { ok: false as const, code: "unavailable" as const };
  }

  const issued = await issueEmailToken(userId, purpose);
  if (!issued) {
    return { ok: false as const, code: "unavailable" as const };
  }

  const path = purpose === "verify-email" ? "/verify-email" : "/reset-password";
  const url = buildAuthLink(path, issued.token);
  if (!url) {
    return { ok: false as const, code: "unavailable" as const, tokenId: issued.id };
  }

  const sent = await sendAuthMail({
    to: email,
    purpose,
    url,
    tokenId: issued.id,
  });
  if (!sent) {
    return { ok: false as const, code: "unavailable" as const, tokenId: issued.id };
  }

  return { ok: true as const, code: "accepted" as const, tokenId: issued.id };
}

export async function findUserForMail(email: string) {
  await connectDB();
  return User.findOne({ email }).select("email");
}

export function firstLimited(decisions: LimitDecision[]) {
  if (decisions.some((decision) => decision === "unavailable")) {
    return "unavailable" as const;
  }
  if (decisions.some((decision) => decision === "limited")) {
    return "limited" as const;
  }
  return "allowed" as const;
}
