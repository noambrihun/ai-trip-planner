import { connectDB } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { hashPassword } from "@/lib/security/password";
import {
  registrationFieldErrors,
  registrationSchema,
  type RegistrationErrors,
  type RegistrationInput,
} from "@/lib/validators/registration-form";

export type CreateUserResult =
  | { ok: true; id: string }
  | { ok: false; code: "invalid"; fieldErrors: RegistrationErrors }
  | { ok: false; code: "duplicate" | "database" };

let userIndexesReady: Promise<void> | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("הרשמת משתמשים זמינה רק בצד השרת.");
  }
}

export async function createUser(input: RegistrationInput): Promise<CreateUserResult> {
  assertServerOnly();
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: "invalid", fieldErrors: registrationFieldErrors(parsed.error) };
  }

  const { passwordHash, passwordSalt } = await hashPassword(parsed.data.password);

  try {
    await connectDB();
    await ensureUserIndexes();
    const created = await User.create({
      username: parsed.data.username,
      email: parsed.data.email,
      passwordHash,
      passwordSalt,
    });
    return { ok: true, id: created.id };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { ok: false, code: "duplicate" };
    }
    return { ok: false, code: "database" };
  }
}

export async function deleteUserById(id: string) {
  assertServerOnly();
  if (!id) {
    return false;
  }

  try {
    await connectDB();
    const deleted = await User.findByIdAndDelete(id);
    return deleted !== null;
  } catch {
    return false;
  }
}

function ensureUserIndexes() {
  userIndexesReady ??= User.createIndexes().then(() => undefined);
  return userIndexesReady;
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
    if (
      typeof value === "object" &&
      value !== null &&
      "code" in value &&
      (value as { code?: unknown }).code === 11000
    ) {
      return true;
    }
  }
  return false;
}
