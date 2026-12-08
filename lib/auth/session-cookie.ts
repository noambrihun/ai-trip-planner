const sessionCookieName = "trip_session";
const sessionMaxAgeSeconds = 14 * 24 * 60 * 60;

export async function readSessionCookie() {
  try {
    const { cookies } = await import("next/headers");
    const store = await cookies();
    return store.get(sessionCookieName)?.value ?? "";
  } catch {
    return "";
  }
}

export async function setSessionCookie(token: string) {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionMaxAgeSeconds,
  });
}

export async function clearSessionCookie() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.delete(sessionCookieName);
}
