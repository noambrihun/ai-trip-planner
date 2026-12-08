import { randomBytes } from "node:crypto";
import type { EmailTokenPurpose } from "@/lib/models/EmailToken";

export type AuthMail = {
  to: string;
  purpose: EmailTokenPurpose;
  url: string;
  tokenId: string;
};

type CapturedAuthMail = AuthMail;

const captured: CapturedAuthMail[] = [];

export function authMailMode(): "fake" | "resend" | "unconfigured" {
  if (process.env.NODE_ENV === "production") {
    return resendReady() ? "resend" : "unconfigured";
  }
  if (process.env.EMAIL_TRANSPORT === "fake") {
    return "fake";
  }
  return resendReady() ? "resend" : "unconfigured";
}

export function readFakeAuthMail() {
  assertFakeAllowed();
  return captured.map((item) => ({ ...item }));
}

export function clearFakeAuthMail() {
  assertFakeAllowed();
  captured.length = 0;
}

export async function settleAuthDelivery(message: AuthMail | null) {
  const task = async () => {
    if (message) {
      await sendAuthMail(message);
      return;
    }
    await prepareComparableDelivery();
  };
  try {
    const { after } = await import("next/server");
    after(task);
  } catch {
    await task();
  }
}

async function prepareComparableDelivery() {
  const token = randomDeliveryToken();
  const url = `https://example.com/reset-password?token=${token}`;
  authMailMode();
  JSON.stringify({
    from: process.env.EMAIL_FROM ?? "",
    to: ["hidden@example.com"],
    subject: subjectFor("reset-password"),
    text: textFor("reset-password", url),
  });
}

function randomDeliveryToken() {
  return randomBytes(32).toString("base64url");
}

export async function sendAuthMail(message: AuthMail) {
  const mode = authMailMode();
  if (mode === "fake") {
    if (process.env.NODE_ENV === "production") {
      return false;
    }
    captured.push({ ...message });
    return true;
  }
  if (mode === "unconfigured") {
    return false;
  }

  return sendWithResend(message);
}

function assertFakeAllowed() {
  if (authMailMode() !== "fake" || process.env.NODE_ENV === "production") {
    throw new Error("שליחה מדומה אינה זמינה.");
  }
}

function resendReady() {
  return (
    typeof process.env.RESEND_API_KEY === "string" &&
    process.env.RESEND_API_KEY.trim().length > 0 &&
    typeof process.env.EMAIL_FROM === "string" &&
    process.env.EMAIL_FROM.trim().length > 0
  );
}

async function sendWithResend(message: AuthMail) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    return false;
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: subjectFor(message.purpose),
        text: textFor(message.purpose, message.url),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      await response.text().catch(() => "");
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function subjectFor(purpose: EmailTokenPurpose) {
  return purpose === "verify-email"
    ? "אימות האימייל ב-AI Trip Planner"
    : "איפוס הסיסמה ב-AI Trip Planner";
}

function textFor(purpose: EmailTokenPurpose, url: string) {
  const action =
    purpose === "verify-email"
      ? "לאימות האימייל פתחו את הקישור. הוא תקף ל-24 שעות וניתן לשימוש פעם אחת."
      : "לבחירת סיסמה חדשה פתחו את הקישור. הוא תקף לשעה וניתן לשימוש פעם אחת.";
  return `שלום,\n${action}\n${url}\n`;
}
