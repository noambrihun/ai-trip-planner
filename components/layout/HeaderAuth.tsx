import { connection } from "next/server";
import { Header } from "@/components/layout/Header";
import { readSessionCookie } from "@/lib/auth/session-cookie";
import { readSessionByToken } from "@/lib/db/sessions";

export async function HeaderAuth() {
  await connection();
  const token = await readSessionCookie();
  const viewer = token ? await readSessionByToken(token) : null;
  return <Header viewer={viewer ? { username: viewer.username } : null} />;
}
