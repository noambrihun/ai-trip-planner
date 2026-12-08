import { consumeEmailToken } from "@/lib/db/email-tokens";
import { User } from "@/lib/models/User";
import {
  findUserForMail,
  firstLimited,
  hashAuthEmail,
  limitAuthRequest,
  mailIsReady,
  sendUserLink,
} from "@/lib/auth/account-mail";
import { recoveryEmailErrors, recoveryEmailSchema } from "@/lib/validators/account-recovery";

const emailLimit = 3;
const ipLimit = 10;

export async function requestVerificationEmail(input: { email: string; ipKey: string }) {
  const parsed = recoveryEmailSchema.safeParse({ email: input.email });
  if (!parsed.success) {
    return {
      ok: false as const,
      code: "invalid" as const,
      fieldErrors: recoveryEmailErrors(parsed.error),
    };
  }

  const decision = firstLimited([
    await limitAuthRequest("verify-email-ip", input.ipKey, ipLimit),
    await limitAuthRequest(
      "verify-email",
      hashAuthEmail("verify-email", parsed.data.email),
      emailLimit,
    ),
  ]);
  if (decision !== "allowed") {
    return { ok: false as const, code: decision };
  }
  if (!mailIsReady()) {
    return { ok: false as const, code: "unavailable" as const };
  }

  const user = await findUserForMail(parsed.data.email);
  if (!user) {
    return { ok: true as const, code: "accepted" as const, tokenId: null };
  }

  const sent = await sendUserLink(user.id, user.email, "verify-email");
  if (!sent.ok) {
    return {
      ok: true as const,
      code: "accepted" as const,
      tokenId: "tokenId" in sent ? sent.tokenId : null,
    };
  }
  return { ok: true as const, code: "accepted" as const, tokenId: sent.tokenId };
}

export async function requestVerificationForUser(input: { userId: string; ipKey: string }) {
  const decision = firstLimited([
    await limitAuthRequest("verify-email-ip", input.ipKey, ipLimit),
    await limitAuthRequest("verify-user", hashAuthEmail("verify-user", input.userId), emailLimit),
  ]);
  if (decision !== "allowed") {
    return { ok: false as const, code: decision };
  }

  const user = await User.findById(input.userId).select("email emailVerifiedAt");
  if (!user) {
    return { ok: false as const, code: "unavailable" as const };
  }
  if (user.emailVerifiedAt instanceof Date) {
    return { ok: true as const, code: "already" as const };
  }
  if (!mailIsReady()) {
    return { ok: false as const, code: "unavailable" as const };
  }

  const sent = await sendUserLink(user.id, user.email, "verify-email");
  if (!sent.ok) {
    return { ok: false as const, code: "unavailable" as const, tokenId: sent.tokenId ?? null };
  }
  return { ok: true as const, code: "accepted" as const, tokenId: sent.tokenId };
}

export async function confirmVerificationEmail(token: string) {
  const result = await consumeEmailToken(token, "verify-email", async (userId, dbSession) => {
    const updated = await User.updateOne(
      { _id: userId },
      { $set: { emailVerifiedAt: new Date() } },
      { session: dbSession },
    );
    if (updated.matchedCount !== 1) {
      throw new Error("user-missing");
    }
  });
  if (result === "consumed") {
    return { ok: true as const };
  }
  return { ok: false as const, code: result };
}
