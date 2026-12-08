import mongoose from "mongoose";
import { confirmPasswordReset, requestPasswordReset } from "../lib/auth/reset-password.ts";
import {
  confirmVerificationEmail,
  requestVerificationEmail,
} from "../lib/auth/verify-email.ts";
import { readTrustedAppOrigin } from "../lib/email/app-origin.ts";
import {
  authMailMode,
  clearFakeAuthMail,
  readFakeAuthMail,
  sendAuthMail,
} from "../lib/email/send-auth-mail.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { deleteEmailTokenById } from "../lib/db/email-tokens.ts";
import { createSession, deleteSessionById } from "../lib/db/sessions.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { EmailToken } from "../lib/models/EmailToken.ts";
import { Session } from "../lib/models/Session.ts";
import { Trip } from "../lib/models/Trip.ts";
import { User } from "../lib/models/User.ts";
import { verifyPassword } from "../lib/security/password.ts";

process.env.EMAIL_TRANSPORT = "fake";
process.env.APP_URL = "http://localhost:3000";

const userIds: string[] = [];
const sessionIds: string[] = [];
const tokenIds = new Set<string>();
const password = `Mail-${crypto.randomUUID()}-pass`;
let networkUsed = false;
let usersBefore = 0;
let tripsBefore = 0;
let sessionsBefore = 0;
const originalFetch = globalThis.fetch;

function rememberUser(id: string) {
  if (!userIds.includes(id)) {
    userIds.push(id);
  }
}

function rememberSession(id: string) {
  if (!sessionIds.includes(id)) {
    sessionIds.push(id);
  }
}

function rememberToken(id: string | null | undefined) {
  if (id) {
    tokenIds.add(id);
  }
}

function tokenFrom(url: string) {
  return new URL(url).searchParams.get("token") ?? "";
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
  usersBefore = await User.countDocuments();
  tripsBefore = await Trip.countDocuments();
  sessionsBefore = await Session.countDocuments();

  const email = `verify-${crypto.randomUUID()}@example.com`;
  const created = await createUser({
    username: "משתמש אימות",
    email,
    password,
  });
  if (!created.ok) {
    throw new Error("יצירת משתמש הבדיקה נכשלה.");
  }
  rememberUser(created.id);
  const stored = await User.findById(created.id).select("emailVerifiedAt");
  const staysUnverified = stored?.emailVerifiedAt == null;

  const unknown = await requestVerificationEmail({
    email: `missing-${crypto.randomUUID()}@example.com`,
    ipKey: `verify-ip-${crypto.randomUUID()}`,
  });
  const known = await requestVerificationEmail({
    email: `  ${email.toUpperCase()}  `,
    ipKey: `verify-ip-${crypto.randomUUID()}`,
  });
  const sameResponse = unknown.ok && known.ok && unknown.code === known.code && unknown.code === "accepted";
  const inbox = readFakeAuthMail();
  rememberToken(known.ok ? known.tokenId : null);
  const hiddenFromUnknown = inbox.length === 1 && inbox[0]?.to === email;
  const verifyToken = inbox[0] ? tokenFrom(inbox[0].url) : "";
  const verified = await confirmVerificationEmail(verifyToken);
  const verifiedUser = await User.findById(created.id).select("emailVerifiedAt");
  const marked = verified.ok && verifiedUser?.emailVerifiedAt instanceof Date;
  const reused = await confirmVerificationEmail(verifyToken);
  const reuseBlocked = !reused.ok && reused.code === "invalid";

  clearFakeAuthMail();
  const parallelRequest = await requestVerificationEmail({
    email,
    ipKey: `verify-ip-${crypto.randomUUID()}`,
  });
  rememberToken(parallelRequest.ok ? parallelRequest.tokenId : null);
  const parallelMail = readFakeAuthMail().at(-1);
  const parallelToken = parallelMail ? tokenFrom(parallelMail.url) : "";
  const [firstConsume, secondConsume] = await Promise.all([
    confirmVerificationEmail(parallelToken),
    confirmVerificationEmail(parallelToken),
  ]);
  const parallelBlocked = [firstConsume, secondConsume].filter((result) => result.ok).length === 1;

  clearFakeAuthMail();
  const expiring = await requestVerificationEmail({
    email,
    ipKey: `verify-ip-${crypto.randomUUID()}`,
  });
  rememberToken(expiring.ok ? expiring.tokenId : null);
  const expiringMail = readFakeAuthMail().at(-1);
  if (expiring.ok && expiring.tokenId) {
    await EmailToken.findByIdAndUpdate(expiring.tokenId, {
      expiresAt: new Date(Date.now() - 60_000),
    });
  }
  const expired = await confirmVerificationEmail(expiringMail ? tokenFrom(expiringMail.url) : "");
  const expiredDoc = expiring.ok && expiring.tokenId ? await EmailToken.findById(expiring.tokenId) : null;
  const expiredBlocked = !expired.ok && expired.code === "invalid" && expiredDoc?.usedAt == null;

  const resetEmail = `reset-${crypto.randomUUID()}@example.com`;
  const resetUser = await createUser({
    username: "משתמש איפוס",
    email: resetEmail,
    password,
  });
  if (!resetUser.ok) {
    throw new Error("יצירת משתמש האיפוס נכשלה.");
  }
  rememberUser(resetUser.id);
  const firstSession = await createSession(resetUser.id);
  const secondSession = await createSession(resetUser.id);
  rememberSession(firstSession.id);
  rememberSession(secondSession.id);
  clearFakeAuthMail();
  const resetRequest = await requestPasswordReset({
    email: resetEmail,
    ipKey: `reset-ip-${crypto.randomUUID()}`,
  });
  rememberToken(resetRequest.ok ? resetRequest.tokenId : null);
  const resetMail = readFakeAuthMail().at(-1);
  const resetToken = resetMail ? tokenFrom(resetMail.url) : "";
  const mismatch = await confirmPasswordReset({
    token: resetToken,
    password: `${password}-new`,
    confirmPassword: `${password}-other`,
    ipKey: `reset-ip-${crypto.randomUUID()}`,
  });
  const mismatchKeepsToken =
    !mismatch.ok &&
    mismatch.code === "fields" &&
    (await EmailToken.findById(resetRequest.ok ? resetRequest.tokenId : ""))?.usedAt == null;

  const originalUpdate = User.updateOne.bind(User);
  User.updateOne = (async () => {
    throw new Error("boom");
  }) as unknown as typeof User.updateOne;
  let rolledBack = false;
  try {
    const failed = await confirmPasswordReset({
      token: resetToken,
      password: `${password}-new`,
      confirmPassword: `${password}-new`,
      ipKey: `reset-ip-${crypto.randomUUID()}`,
    });
    const afterFailure = await EmailToken.findById(resetRequest.ok ? resetRequest.tokenId : "");
    const stillOld = await User.findById(resetUser.id).select("+passwordHash +passwordSalt");
    rolledBack =
      !failed.ok &&
      failed.code === "failed" &&
      afterFailure?.usedAt == null &&
      stillOld !== null &&
      (await verifyPassword(password, stillOld.passwordSalt, stillOld.passwordHash));
  } finally {
    User.updateOne = originalUpdate as unknown as typeof User.updateOne;
  }

  const changed = await confirmPasswordReset({
    token: resetToken,
    password: `${password}-new`,
    confirmPassword: `${password}-new`,
    ipKey: `reset-ip-${crypto.randomUUID()}`,
  });
  const updatedUser = await User.findById(resetUser.id).select("+passwordHash +passwordSalt emailVerifiedAt");
  const passwordChanged =
    changed.ok &&
    updatedUser !== null &&
    updatedUser.emailVerifiedAt instanceof Date &&
    (await verifyPassword(`${password}-new`, updatedUser.passwordSalt, updatedUser.passwordHash)) &&
    !(await verifyPassword(password, updatedUser.passwordSalt, updatedUser.passwordHash));
  const sessionsRevoked =
    (await Session.findById(firstSession.id)) === null &&
    (await Session.findById(secondSession.id)) === null;

  clearFakeAuthMail();
  const parallelReset = await requestPasswordReset({
    email: resetEmail,
    ipKey: `reset-ip-${crypto.randomUUID()}`,
  });
  rememberToken(parallelReset.ok ? parallelReset.tokenId : null);
  const parallelResetToken = tokenFrom(readFakeAuthMail().at(-1)?.url ?? "http://localhost:3000/reset-password");
  const [resetA, resetB] = await Promise.all([
    confirmPasswordReset({
      token: parallelResetToken,
      password: `${password}-next`,
      confirmPassword: `${password}-next`,
      ipKey: `reset-ip-a-${crypto.randomUUID()}`,
    }),
    confirmPasswordReset({
      token: parallelResetToken,
      password: `${password}-next`,
      confirmPassword: `${password}-next`,
      ipKey: `reset-ip-b-${crypto.randomUUID()}`,
    }),
  ]);
  const parallelResetBlocked = [resetA, resetB].filter((result) => result.ok).length === 1;

  const limitEmail = `limit-${crypto.randomUUID()}@example.com`;
  const limitUser = await createUser({
    username: "משתמש מגבלה",
    email: limitEmail,
    password,
  });
  if (limitUser.ok) {
    rememberUser(limitUser.id);
  }
  const limitResults = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const result = await requestPasswordReset({
      email: limitEmail,
      ipKey: `limit-ip-${attempt}-${crypto.randomUUID()}`,
    });
    limitResults.push(result);
    rememberToken(result.ok ? result.tokenId : null);
  }
  const blockedLimit = await requestPasswordReset({
    email: limitEmail,
    ipKey: `limit-ip-6-${crypto.randomUUID()}`,
  });
  const rateLimited =
    limitResults.every((result) => result.ok && result.code === "accepted") &&
    !blockedLimit.ok &&
    blockedLimit.code === "limited";

  const savedUrl = process.env.APP_URL;
  process.env.APP_URL = "https://user:secret@example.com/phish";
  clearFakeAuthMail();
  const unsafeOrigin = await requestPasswordReset({
    email: resetEmail,
    ipKey: `reset-ip-${crypto.randomUUID()}`,
  });
  const originRejected = readTrustedAppOrigin() === null && !unsafeOrigin.ok && unsafeOrigin.code === "unavailable" && readFakeAuthMail().length === 0;
  process.env.APP_URL = savedUrl;

  const previousNodeEnv = process.env.NODE_ENV;
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.EMAIL_FROM;
  const env = process.env as Record<string, string | undefined>;
  delete env.RESEND_API_KEY;
  delete env.EMAIL_FROM;
  env.NODE_ENV = "production";
  env.EMAIL_TRANSPORT = "fake";
  let fakeReadBlocked = false;
  try {
    readFakeAuthMail();
  } catch {
    fakeReadBlocked = true;
  }
  const productionBlocked = authMailMode() === "unconfigured" && fakeReadBlocked;
  const productionSend = await sendAuthMail({
    to: "person@example.com",
    purpose: "verify-email",
    url: "https://example.com/verify-email?token=dummy",
    tokenId: "not-real",
  });
  env.NODE_ENV = previousNodeEnv;
  env.EMAIL_TRANSPORT = "fake";
  if (previousKey) {
    env.RESEND_API_KEY = previousKey;
  }
  if (previousFrom) {
    env.EMAIL_FROM = previousFrom;
  }
  const productionSilent = productionBlocked && productionSend === false && !networkUsed;

  const leaked = JSON.stringify({
    sameResponse,
    hiddenFromUnknown,
    marked,
    reuseBlocked,
  }).includes(password);

  console.log(
    JSON.stringify({
      staysUnverified,
      sameResponse,
      hiddenFromUnknown,
      marked,
      reuseBlocked,
      parallelBlocked,
      expiredBlocked,
      mismatchKeepsToken,
      rolledBack,
      passwordChanged,
      sessionsRevoked,
      parallelResetBlocked,
      rateLimited,
      originRejected,
      productionSilent,
      leaked,
      networkUsed,
    }),
  );

  const flags = [
    staysUnverified,
    sameResponse,
    hiddenFromUnknown,
    marked,
    reuseBlocked,
    parallelBlocked,
    expiredBlocked,
    mismatchKeepsToken,
    rolledBack,
    passwordChanged,
    sessionsRevoked,
    parallelResetBlocked,
    rateLimited,
    originRejected,
    productionSilent,
    !leaked,
    !networkUsed,
  ];
  if (flags.some((flag) => !flag)) {
    process.exitCode = 1;
  }

  const usersMid = await User.countDocuments();
  if (usersMid !== usersBefore + userIds.length || (await Trip.countDocuments()) !== tripsBefore) {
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
    const usersGone = (await User.countDocuments({ _id: { $in: userIds } })) === 0;
    const usersRestored = (await User.countDocuments()) === usersBefore;
    const tripsUntouched = (await Trip.countDocuments()) === tripsBefore;
    const sessionsRestored = (await Session.countDocuments()) === sessionsBefore;
    console.log(
      JSON.stringify({
        removed: removed.every(Boolean) && usersGone && usersRestored && tripsUntouched && sessionsRestored,
        tokens: tokenIds.size,
        sessions: sessionIds.length,
        users: userIds.length,
      }),
    );
    if (!removed.every(Boolean) || !usersGone || !usersRestored || !tripsUntouched || !sessionsRestored) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
