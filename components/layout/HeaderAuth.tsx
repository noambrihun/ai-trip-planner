import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { Header } from "@/components/layout/Header";

export async function HeaderAuth() {
  await connection();
  const viewer = await readCurrentUser();
  return <Header viewer={viewer ? { username: viewer.username } : null} />;
}
