"use server";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { readCurrentUser } from "@/lib/auth/current-user";
import { confirmVerificationEmail, requestVerificationEmail, requestVerificationForUser } from "@/lib/auth/verify-email";
import { readClientRateLimitKey } from "@/lib/security/request-identity";
import type { RecoveryEmailErrors } from "@/lib/validators/account-recovery";

export type VerifyRequestState = {
  message: string | null;
  fieldErrors: RecoveryEmailErrors;
  email: string;
};

export type VerifyConfirmState = {
  ok: boolean;
  message: string | null;
};

const acceptedMessage = "אם יש חשבון עם האימייל הזה, נשלח קישור.";
const sentMessage = "הקישור נשלח.";
const alreadyMessage = "האימייל כבר מאומת.";
const limitMessage = "חרגנו ממגבלת הבקשות. נסו שוב מאוחר יותר.";
const unavailableMessage = "לא הצלחנו לשלוח את הקישור. נסו שוב מאוחר יותר.";
const verifiedMessage = "האימייל אומת.";
const invalidMessage = "הקישור לא תקין או שפג תוקפו.";

export async function requestVerificationLink(
  _previous: VerifyRequestState,
  formData: FormData,
): Promise<VerifyRequestState> {
  await connection();
  const email = readField(formData, "email");
  const result = await requestVerificationEmail({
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

export async function sendMyVerificationLink(
  previous: VerifyRequestState,
  formData: FormData,
): Promise<VerifyRequestState> {
  void previous;
  void formData;
  await connection();
  const viewer = await readCurrentUser();
  if (!viewer) {
    redirect("/login");
  }

  const result = await requestVerificationForUser({
    userId: viewer.userId,
    ipKey: await readClientRateLimitKey(),
  });
  if (!result.ok && result.code === "limited") {
    return { message: limitMessage, fieldErrors: {}, email: "" };
  }
  if (!result.ok) {
    return { message: unavailableMessage, fieldErrors: {}, email: "" };
  }
  if (result.code === "already") {
    return { message: alreadyMessage, fieldErrors: {}, email: "" };
  }
  return { message: sentMessage, fieldErrors: {}, email: "" };
}

export async function confirmVerificationLink(
  _previous: VerifyConfirmState,
  formData: FormData,
): Promise<VerifyConfirmState> {
  await connection();
  const result = await confirmVerificationEmail(readField(formData, "token"));
  if (!result.ok) {
    return { ok: false, message: invalidMessage };
  }
  return { ok: true, message: verifiedMessage };
}

function readField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
