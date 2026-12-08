"use server";

import { connection } from "next/server";
import { requestPasswordReset } from "@/lib/auth/reset-password";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import type { RecoveryEmailErrors } from "@/lib/validators/account-recovery";

export type ForgotPasswordState = {
  message: string | null;
  fieldErrors: RecoveryEmailErrors;
  email: string;
};

const acceptedMessage = "אם יש חשבון עם האימייל הזה, נשלח קישור.";
const limitMessage = "חרגנו ממגבלת הבקשות. נסו שוב מאוחר יותר.";
const unavailableMessage = "לא הצלחנו לשלוח את הקישור. נסו שוב מאוחר יותר.";

export async function requestPasswordResetLink(
  _previous: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  await connection();
  const email = readField(formData, "email");
  const result = await requestPasswordReset({
    email,
    ipKey: await readClientRateLimitKey(),
  });
  if (!result.ok && result.code === "invalid") {
    return { message: null, fieldErrors: result.fieldErrors, email };
  }
  if (!result.ok && result.code === "limited") {
    return { message: limitMessage, fieldErrors: {}, email };
  }
  if (!result.ok) {
    return { message: unavailableMessage, fieldErrors: {}, email };
  }
  return { message: acceptedMessage, fieldErrors: {}, email };
}

function readField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
