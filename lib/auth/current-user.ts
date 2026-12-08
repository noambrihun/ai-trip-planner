import { cache } from "react";
import { readSessionCookie } from "@/lib/auth/session-cookie";
import { readSessionByToken, type CurrentViewer } from "@/lib/db/sessions";

export const readCurrentUser = cache(async (): Promise<CurrentViewer | null> => {
  const token = await readSessionCookie();
  if (!token) {
    return null;
  }
  return readSessionByToken(token);
});
