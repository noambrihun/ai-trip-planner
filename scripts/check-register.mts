import mongoose from "mongoose";
import { connectDB } from "../lib/db/mongodb.ts";
import { consumeRateLimit } from "../lib/db/rate-limit.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { User } from "../lib/models/User.ts";
import { verifyPassword } from "../lib/security/password.ts";

const createdIds: string[] = [];
const password = `Test-${crypto.randomUUID()}-pass`;

function remember(id: string) {
  if (!createdIds.includes(id)) {
    createdIds.push(id);
  }
}

try {
  await connectDB();
  const invalid = await createUser({
    username: "א",
    email: "not-an-email",
    password: "short",
  });
  const invalidEmail = `missing-${crypto.randomUUID()}@example.com`;
  const invalidStored = await User.findOne({ email: invalidEmail });

  const email = `register-${crypto.randomUUID()}@example.com`;
  const created = await createUser({
    username: "משתמש בדיקה",
    email: `  ${email.toUpperCase()}  `,
    password,
  });
  if (created.ok) {
    remember(created.id);
  }

  const stored = created.ok
    ? await User.findById(created.id).select("+passwordHash +passwordSalt")
    : null;
  const documentText = stored ? JSON.stringify(stored.toObject()) : "";
  const passwordHidden =
    stored !== null &&
    stored.email === email &&
    stored.passwordHash !== password &&
    !documentText.includes(password) &&
    (await verifyPassword(password, stored.passwordSalt, stored.passwordHash)) &&
    !(await verifyPassword(`${password}-wrong`, stored.passwordSalt, stored.passwordHash));

  const duplicateEmail = `parallel-${crypto.randomUUID()}@example.com`;
  const [first, second] = await Promise.all([
    createUser({ username: "בדיקה אחת", email: duplicateEmail, password }),
    createUser({ username: "בדיקה שתיים", email: duplicateEmail.toUpperCase(), password }),
  ]);
  for (const result of [first, second]) {
    if (result.ok) {
      remember(result.id);
    }
  }
  const duplicateBlocked =
    [first, second].filter((result) => result.ok).length === 1 &&
    [first, second].some((result) => !result.ok && result.code === "duplicate");
  const duplicateCount = await User.countDocuments({ email: duplicateEmail });

  const rateKey = `test-register-${crypto.randomUUID()}`;
  const allowed = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    allowed.push(await consumeRateLimit("register", rateKey, 2, 60_000));
  }
  const blocked = await consumeRateLimit("register", rateKey, 2, 60_000);

  console.log(
    JSON.stringify({
      invalidBlocked: !invalid.ok && invalid.code === "invalid" && invalidStored === null,
      registered: created.ok === true,
      passwordHidden,
      duplicateBlocked: duplicateBlocked && duplicateCount === 1,
      rateLimited: allowed.every((result) => result === "allowed") && blocked === "limited",
      leaked: documentText.includes(password),
    }),
  );

  if (!created.ok || !passwordHidden || !duplicateBlocked || duplicateCount !== 1 || blocked !== "limited") {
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
    const removed = [];
    for (const id of createdIds) {
      removed.push(await deleteUserById(id));
      const after = await User.findById(id);
      if (after) {
        removed.push(false);
      }
    }
    if (createdIds.length > 0) {
      console.log(JSON.stringify({ removed: removed.every(Boolean), ids: createdIds.length }));
      if (!removed.every(Boolean)) {
        process.exitCode = 1;
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}
