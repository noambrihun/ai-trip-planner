"use server";

import { connection } from "next/server";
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

const invalidMessage = "לא ניתן להשלים את ההרשמה עם הפרטים שהוזנו.";
const duplicateMessage = "כבר קיים חשבון עם האימייל הזה.";
const limitMessage = "חרגנו ממגבלת ההרשמות. נסו שוב מאוחר יותר.";
const databaseMessage = "ההרשמה נכשלה. נסו שוב מאוחר יותר.";
const successMessage = "ההרשמה הושלמה.";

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
  const limit = await consumeRateLimit(
    "register",
    await readClientRateLimitKey(),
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
  if (!created.ok && created.code === "invalid") {
    return {
      ok: false,
      message: invalidMessage,
      fieldErrors: created.fieldErrors,
      values,
    };
  }
  if (!created.ok && created.code === "duplicate") {
    return { ok: false, message: duplicateMessage, fieldErrors: {}, values };
  }
  if (!created.ok) {
    return { ok: false, message: databaseMessage, fieldErrors: {}, values };
  }

  return { ok: true, message: successMessage, fieldErrors: {}, values };
}

function readField(formData: FormData, name: RegistrationField) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
