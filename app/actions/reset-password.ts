"use server";

import { connection } from "next/server";
import { confirmPasswordReset } from "@/lib/auth/reset-password";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import type { ResetPasswordErrors } from "@/lib/validators/account-recovery";

export type ResetPasswordState = {
  ok: boolean;
  message: string | null;
  fieldErrors: ResetPasswordErrors;
};

const successMessage = "הסיסמה הוחלפה. אפשר להתחבר עם הסיסמה החדשה.";
const invalidMessage = "הקישור לא תקין או שפג תוקפו.";
const limitMessage = "חרגנו ממגבלת הבקשות. נסו שוב מאוחר יותר.";
const unavailableMessage = "לא הצלחנו להחליף את הסיסמה. נסו שוב מאוחר יותר.";

export async function chooseNewPassword(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  await connection();
  const result = await confirmPasswordReset({
    token: readField(formData, "token"),
    password: readField(formData, "password"),
    confirmPassword: readField(formData, "confirmPassword"),
    ipKey: await readClientRateLimitKey(),
  });
  if (!result.ok && result.code === "fields") {
    return { ok: false, message: null, fieldErrors: result.fieldErrors };
  }
  if (!result.ok && result.code === "limited") {
    return { ok: false, message: limitMessage, fieldErrors: {} };
  }
  if (!result.ok && (result.code === "failed" || result.code === "unavailable")) {
    return { ok: false, message: unavailableMessage, fieldErrors: {} };
  }
  if (!result.ok) {
    return { ok: false, message: invalidMessage, fieldErrors: {} };
  }
  return { ok: true, message: successMessage, fieldErrors: {} };
}

function readField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
