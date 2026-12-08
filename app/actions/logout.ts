"use server";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { clearSessionCookie, readSessionCookie } from "@/lib/auth/session-cookie";
import { revokeSessionByToken } from "@/lib/db/sessions";

export async function logout() {
  await connection();
  const token = await readSessionCookie();
  if (token) {
    await revokeSessionByToken(token);
  }
  await clearSessionCookie();
  redirect("/");
}
