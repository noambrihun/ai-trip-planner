import mongoose from "mongoose";
import { loginUser } from "../lib/auth/login.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { consumeRateLimit } from "../lib/db/rate-limit.ts";
import {
  deleteSessionById,
  hashToken,
  readSessionByToken,
  revokeSessionByToken,
} from "../lib/db/sessions.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { Session } from "../lib/models/Session.ts";
import { User } from "../lib/models/User.ts";

const createdUserIds: string[] = [];
const createdSessionIds: string[] = [];
const password = `Login-${crypto.randomUUID()}-pass`;
const email = `login-${crypto.randomUUID()}@example.com`;

function rememberUser(id: string) {
  if (!createdUserIds.includes(id)) {
    createdUserIds.push(id);
  }
}

function rememberSession(id: string) {
  if (!createdSessionIds.includes(id)) {
    createdSessionIds.push(id);
  }
}

try {
  await connectDB();
  const created = await createUser({
    username: "משתמש מחובר",
    email,
    password,
  });
  if (!created.ok) {
    throw new Error("יצירת משתמש הבדיקה נכשלה.");
  }
  rememberUser(created.id);

  const invalidForm = await loginUser({
    email: "not-an-email",
    password: "",
    ipKey: `test-login-form-${crypto.randomUUID()}`,
  });
  const wrongPassword = await loginUser({
    email,
    password: `${password}-wrong`,
    ipKey: `test-login-wrong-${crypto.randomUUID()}`,
  });
  const unknownEmail = await loginUser({
    email: `missing-${crypto.randomUUID()}@example.com`,
    password,
    ipKey: `test-login-missing-${crypto.randomUUID()}`,
  });
  const loggedIn = await loginUser({
    email: `  ${email.toUpperCase()}  `,
    password,
    ipKey: `test-login-ok-${crypto.randomUUID()}`,
  });
  if (!loggedIn.ok) {
    throw new Error("התחברות תקינה נכשלה.");
  }
  rememberSession(loggedIn.sessionId);

  const sessionDocument = await Session.findById(loggedIn.sessionId);
  const sessionText = sessionDocument ? JSON.stringify(sessionDocument.toObject()) : "";
  const viewer = await readSessionByToken(loggedIn.token);
  const sessionValid =
    viewer?.userId === created.id &&
    viewer.username === "משתמש מחובר" &&
    sessionDocument?.tokenHash === hashToken(loggedIn.token) &&
    sessionDocument.tokenHash !== loggedIn.token &&
    !sessionText.includes(loggedIn.token) &&
    !sessionText.includes(password);

  await Session.findByIdAndUpdate(loggedIn.sessionId, {
    expiresAt: new Date(Date.now() - 60_000),
  });
  const expiredViewer = await readSessionByToken(loggedIn.token);

  const replacement = await loginUser({
    email,
    password,
    ipKey: `test-login-logout-${crypto.randomUUID()}`,
  });
  if (!replacement.ok) {
    throw new Error("יצירת סשן להתנתקות נכשלה.");
  }
  rememberSession(replacement.sessionId);
  const revoked = await revokeSessionByToken(replacement.token);
  const afterLogout = await readSessionByToken(replacement.token);

  const limitedEmail = `limited-${crypto.randomUUID()}@example.com`;
  const limitedIp = `test-login-email-limit-${crypto.randomUUID()}`;
  const failures = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    failures.push(
      await loginUser({
        email: limitedEmail,
        password: `${password}-no`,
        ipKey: limitedIp,
      }),
    );
  }
  const blockedEmail = await loginUser({
    email: limitedEmail,
    password: `${password}-no`,
    ipKey: limitedIp,
  });

  const blockedIpKey = `test-login-ip-limit-${crypto.randomUUID()}`;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await consumeRateLimit("login-ip", blockedIpKey, 20, 15 * 60 * 1000);
  }
  const blockedIp = await loginUser({
    email,
    password,
    ipKey: blockedIpKey,
  });

  const sameCredentialCode =
    !wrongPassword.ok &&
    wrongPassword.code === "credentials" &&
    !unknownEmail.ok &&
    unknownEmail.code === "credentials";

  console.log(
    JSON.stringify({
      invalidForm: !invalidForm.ok && invalidForm.code === "invalid",
      credentialsRejected: sameCredentialCode,
      loggedIn: true,
      sessionValid,
      expiredBlocked: expiredViewer === null,
      loggedOut: revoked && afterLogout === null,
      emailLimited:
        failures.every((result) => !result.ok && result.code === "credentials") &&
        !blockedEmail.ok &&
        blockedEmail.code === "limited",
      ipLimited: !blockedIp.ok && blockedIp.code === "limited",
      leaked: sessionText.includes(password) || sessionText.includes(loggedIn.token),
    }),
  );

  if (
    !sessionValid ||
    expiredViewer !== null ||
    !revoked ||
    afterLogout !== null ||
    blockedEmail.ok ||
    blockedEmail.code !== "limited" ||
    blockedIp.ok ||
    blockedIp.code !== "limited"
  ) {
    process.exitCode = 1;
  }
} catch (error) {
  const message = String(error instanceof Error ? error.message : error).replace(
    /mongodb(\+srv)?:\/\/\S+/gi,
    "[uri]",
  );
  console.log(JSON.stringify({ failed: true, message }));
  process.exitCode = 1;
} finally {
  try {
    const removedSessions = [];
    for (const id of createdSessionIds) {
      await deleteSessionById(id);
      removedSessions.push((await Session.findById(id)) === null);
    }
    const removedUsers = [];
    for (const id of createdUserIds) {
      await deleteUserById(id);
      removedUsers.push((await User.findById(id)) === null);
    }
    console.log(
      JSON.stringify({
        removedSessions: createdSessionIds.length === 0 || removedSessions.every(Boolean),
        removedUsers: createdUserIds.length === 0 || removedUsers.every(Boolean),
      }),
    );
    if (
      (createdSessionIds.length > 0 && !removedSessions.every(Boolean)) ||
      (createdUserIds.length > 0 && !removedUsers.every(Boolean))
    ) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
