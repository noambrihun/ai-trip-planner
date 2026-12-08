import { deleteSessionsForUser } from "@/lib/db/sessions";
import { consumeEmailToken } from "@/lib/db/email-tokens";
import { User } from "@/lib/models/User";
import { hashPassword } from "@/lib/security/password";
import {
  findUserForMail,
  firstLimited,
  hashAuthEmail,
  limitAuthRequest,
  mailIsReady,
} from "@/lib/auth/account-mail";
import { balanceEmailTokenWrite, issueEmailToken } from "@/lib/db/email-tokens";
import { buildAuthLink } from "@/lib/email/app-origin";
import { settleAuthDelivery, type AuthMail } from "@/lib/email/send-auth-mail";
import {
  recoveryEmailErrors,
  recoveryEmailSchema,
  resetPasswordErrors,
  resetPasswordSchema,
} from "@/lib/validators/account-recovery";

const emailLimit = 5;
const requestIpLimit = 10;
const confirmIpLimit = 10;

export async function requestPasswordReset(input: { email: string; ipKey: string }) {
  const parsed = recoveryEmailSchema.safeParse({ email: input.email });
  if (!parsed.success) {
    return {
      ok: false as const,
      code: "invalid" as const,
      fieldErrors: recoveryEmailErrors(parsed.error),
    };
  }

  const decision = firstLimited([
    await limitAuthRequest("reset-request-ip", input.ipKey, requestIpLimit),
    await limitAuthRequest(
      "reset-request",
      hashAuthEmail("reset-request", parsed.data.email),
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
  let tokenId: string | null = null;
  let mail: AuthMail | null = null;
  if (user) {
    const issued = await issueEmailToken(user.id, "reset-password");
    if (issued) {
      tokenId = issued.id;
      const url = buildAuthLink("/reset-password", issued.token);
      if (url) {
        mail = {
          to: user.email,
          purpose: "reset-password",
          url,
          tokenId: issued.id,
        };
      }
    }
  } else {
    await balanceEmailTokenWrite("reset-password");
  }
  await settleAuthDelivery(mail);
  return { ok: true as const, code: "accepted" as const, tokenId };
}

export async function confirmPasswordReset(input: {
  token: string;
  password: string;
  confirmPassword: string;
  ipKey: string;
}) {
  const decision = await limitAuthRequest("reset-confirm-ip", input.ipKey, confirmIpLimit);
  if (decision !== "allowed") {
    return { ok: false as const, code: decision };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: input.password,
    confirmPassword: input.confirmPassword,
  });
  if (!parsed.success) {
    return {
      ok: false as const,
      code: "fields" as const,
      fieldErrors: resetPasswordErrors(parsed.error),
    };
  }

  const { passwordHash, passwordSalt } = await hashPassword(parsed.data.password);
  const verifiedAt = new Date();
  const result = await consumeEmailToken(input.token, "reset-password", async (userId, dbSession) => {
    const updated = await User.updateOne(
      { _id: userId },
      { $set: { passwordHash, passwordSalt, emailVerifiedAt: verifiedAt } },
      { session: dbSession },
    );
    if (updated.matchedCount !== 1) {
      throw new Error("user-missing");
    }
    await deleteSessionsForUser(userId, dbSession);
  });

  if (result === "consumed") {
    return { ok: true as const };
  }
  return { ok: false as const, code: result };
}
