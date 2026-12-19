import { connection } from "next/server";
import { readCurrentUser } from "@/lib/auth/current-user";
import { AccountMenu } from "@/components/layout/Header";

export async function HeaderAuth({
  stacked = false,
}: {
  stacked?: boolean;
}) {
  await connection();
  const viewer = await readCurrentUser();
  return <AccountMenu viewer={viewer ? { username: viewer.username } : null} stacked={stacked} />;
}
