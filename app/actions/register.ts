"use server";

import { after, connection } from "next/server";
import { registrationAccountState } from "@/lib/auth/registration-result";
import { requestVerificationEmail } from "@/lib/auth/verify-email";
import { createUser } from "@/lib/db/users";
import { consumeRateLimit } from "@/lib/db/rate-limit";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import {
  type RegistrationErrors,
  type RegistrationField,
} from "@/lib/validators/registration-form";

const registrationLimit = 8;
const registrationWindowMs = 60 * 60 * 1000;

export type RegisterState = {
  ok: boolean | null;
  message: string | null;
  fieldErrors: RegistrationErrors;
  values: { username: string; email: string };
};

const limitMessage = "חרגנו ממגבלת ההרשמות. נסו שוב מאוחר יותר.";
const databaseMessage = "ההרשמה נכשלה. נסו שוב מאוחר יותר.";

export async function registerAccount(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  await connection();
  const values = {
    username: readField(formData, "username"),
    email: readField(formData, "email"),
  };
  const password = readField(formData, "password");
  const rateLimitKey = await readClientRateLimitKey();
  const limit = await consumeRateLimit(
    "register",
    rateLimitKey,
    registrationLimit,
    registrationWindowMs,
  );
  if (limit === "limited") {
    return { ok: false, message: limitMessage, fieldErrors: {}, values };
  }
  if (limit === "unavailable") {
    return { ok: false, message: databaseMessage, fieldErrors: {}, values };
  }

  const created = await createUser({ ...values, password });
  const account = registrationAccountState(created);
  if (created.ok) {
    await scheduleVerificationEmail(values.email, rateLimitKey);
  }
  return { ...account, values };
}

async function scheduleVerificationEmail(email: string, ipKey: string) {
  const task = () => requestVerificationEmail({ email, ipKey }).then(() => undefined);
  try {
    after(task);
  } catch {
    await task().catch(() => undefined);
  }
}

function readField(formData: FormData, name: RegistrationField) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
