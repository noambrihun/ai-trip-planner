"use server";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loginUser } from "@/lib/auth/login";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import type { LoginErrors, LoginField } from "@/lib/validators/login-form";

export type LoginState = {
  message: string | null;
  fieldErrors: LoginErrors;
  email: string;
};

const credentialsMessage = "האימייל או הסיסמה שגויים.";
const limitMessage = "חרגנו ממגבלת ניסיונות ההתחברות. נסו שוב מאוחר יותר.";
const unavailableMessage = "ההתחברות נכשלה. נסו שוב מאוחר יותר.";

export async function loginAccount(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  await connection();
  const email = readField(formData, "email");
  const password = readField(formData, "password");
  const result = await loginUser({
    email,
    password,
    ipKey: await readClientRateLimitKey(),
  });

  if (!result.ok && result.code === "invalid") {
    return { message: null, fieldErrors: result.fieldErrors, email };
  }
  if (!result.ok && result.code === "limited") {
    return { message: limitMessage, fieldErrors: {}, email };
  }
  if (!result.ok && result.code === "unavailable") {
    return { message: unavailableMessage, fieldErrors: {}, email };
  }
  if (!result.ok) {
    return { message: credentialsMessage, fieldErrors: {}, email };
  }

  await setSessionCookie(result.token);
  redirect("/");
}

function readField(formData: FormData, name: LoginField) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
