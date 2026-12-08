import mongoose from "mongoose";
import { loginUser } from "../lib/auth/login.ts";
import {
  registrationAccountState,
  registrationSuccessMessage,
} from "../lib/auth/registration-result.ts";
import { requestPasswordReset } from "../lib/auth/reset-password.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { deleteEmailTokenById } from "../lib/db/email-tokens.ts";
import { consumeRateLimit } from "../lib/db/rate-limit.ts";
import { deleteSessionById } from "../lib/db/sessions.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { clearFakeAuthMail, readFakeAuthMail } from "../lib/email/send-auth-mail.ts";
import { EmailToken } from "../lib/models/EmailToken.ts";
import { Session } from "../lib/models/Session.ts";
import { User } from "../lib/models/User.ts";

process.env.EMAIL_TRANSPORT = "fake";
process.env.APP_URL = "http://localhost:3000";

const userIds: string[] = [];
const sessionIds: string[] = [];
const tokenIds = new Set<string>();
const password = `Fix-${crypto.randomUUID()}-pass`;
const originalFetch = globalThis.fetch;
let networkUsed = false;

function rememberUser(id: string) {
  if (!userIds.includes(id)) {
    userIds.push(id);
  }
}

function rememberToken(id: string | null | undefined) {
  if (id) {
    tokenIds.add(id);
  }
}

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@");
}

globalThis.fetch = async () => {
  networkUsed = true;
  throw new Error("network-blocked");
};

try {
  await connectDB();
  clearFakeAuthMail();

  const email = `reg-${crypto.randomUUID()}@example.com`;
  const created = await createUser({
    username: "משתמש הרשמה",
    email,
    password,
  });
  const duplicate = await createUser({
    username: "משתמש אחר",
    email: `  ${email.toUpperCase()}  `,
    password: `${password}-other`,
  });
  if (created.ok) {
    rememberUser(created.id);
  }
  const createdState = registrationAccountState(
    created.ok ? created : { ok: false, code: "database" },
  );
  const duplicateState = registrationAccountState(duplicate);
  const registrationHidden =
    created.ok &&
    !duplicate.ok &&
    duplicate.code === "duplicate" &&
    createdState.ok &&
    duplicateState.ok &&
    createdState.message === registrationSuccessMessage &&
    duplicateState.message === createdState.message &&
    !duplicateState.message.includes("כבר קיים") &&
    Object.keys(duplicateState.fieldErrors).length === 0;

  const loginEmail = `login-${crypto.randomUUID()}@example.com`;
  const loginUserRecord = await createUser({
    username: "משתמש התחברות",
    email: loginEmail,
    password,
  });
  if (!loginUserRecord.ok) {
    throw new Error("יצירת משתמש ההתחברות נכשלה.");
  }
  rememberUser(loginUserRecord.id);
  const loginIp = `fix-login-${crypto.randomUUID()}`;
  const success = await loginUser({ email: loginEmail, password, ipKey: loginIp });
  if (success.ok) {
    sessionIds.push(success.sessionId);
  }
  const failures = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    failures.push(
      await loginUser({
        email: loginEmail,
        password: `${password}-no`,
        ipKey: `${loginIp}-${attempt}`,
      }),
    );
  }
  const blockedAfterFailures = await loginUser({
    email: loginEmail,
    password: `${password}-no`,
    ipKey: `${loginIp}-blocked`,
  });
  const successNotCounted =
    success.ok &&
    failures.every((result) => !result.ok && result.code === "credentials") &&
    !blockedAfterFailures.ok &&
    blockedAfterFailures.code === "limited";

  const parallelEmail = `parallel-${crypto.randomUUID()}@example.com`;
  const parallel = await Promise.all(
    Array.from({ length: 6 }, (_value, index) =>
      loginUser({
        email: parallelEmail,
        password: `${password}-no`,
        ipKey: `fix-parallel-${index}-${crypto.randomUUID()}`,
      }),
    ),
  );
  const parallelGuarded =
    parallel.filter((result) => !result.ok && result.code === "credentials").length === 5 &&
    parallel.filter((result) => !result.ok && result.code === "limited").length === 1;

  const ipKey = `fix-ip-${crypto.randomUUID()}`;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await consumeRateLimit("login-ip", ipKey, 20, 15 * 60 * 1000);
  }
  const ipBlocked = await loginUser({
    email: loginEmail,
    password,
    ipKey,
  });
  const ipStillLimited = !ipBlocked.ok && ipBlocked.code === "limited";

  clearFakeAuthMail();
  const tokensBefore = await EmailToken.countDocuments();
  const missingReset = await requestPasswordReset({
    email: `missing-${crypto.randomUUID()}@example.com`,
    ipKey: `fix-reset-missing-${crypto.randomUUID()}`,
  });
  const tokensAfterMissing = await EmailToken.countDocuments();
  const knownReset = await requestPasswordReset({
    email: loginEmail,
    ipKey: `fix-reset-known-${crypto.randomUUID()}`,
  });
  rememberToken(knownReset.ok ? knownReset.tokenId : null);
  const inbox = readFakeAuthMail();
  const resetComparable =
    missingReset.ok &&
    knownReset.ok &&
    missingReset.code === "accepted" &&
    knownReset.code === missingReset.code &&
    tokensAfterMissing === tokensBefore &&
    inbox.length === 1 &&
    inbox[0]?.to === loginEmail &&
    !networkUsed;

  console.log(
    JSON.stringify({
      registrationHidden,
      successNotCounted,
      parallelGuarded,
      ipStillLimited,
      resetComparable,
      networkUsed,
    }),
  );

  if (
    !registrationHidden ||
    !successNotCounted ||
    !parallelGuarded ||
    !ipStillLimited ||
    !resetComparable ||
    networkUsed
  ) {
    process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({ failed: true, message: redact(error instanceof Error ? error.message : error) }));
  process.exitCode = 1;
} finally {
  globalThis.fetch = originalFetch;
  try {
    const extraTokens = await EmailToken.find({ userId: { $in: userIds } }).select("_id");
    for (const token of extraTokens) {
      rememberToken(token.id);
    }
    const removed: boolean[] = [];
    for (const id of tokenIds) {
      await deleteEmailTokenById(id);
      removed.push((await EmailToken.findById(id)) === null);
    }
    for (const id of sessionIds) {
      await deleteSessionById(id);
      removed.push((await Session.findById(id)) === null);
    }
    for (const id of userIds) {
      await deleteUserById(id);
      removed.push((await User.findById(id)) === null);
    }
    console.log(JSON.stringify({ removed: removed.every(Boolean), users: userIds.length, tokens: tokenIds.size }));
    if (!removed.every(Boolean)) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
