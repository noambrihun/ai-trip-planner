export function readTrustedAppOrigin() {
  const raw = process.env.APP_URL;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }

  if (url.username || url.password || url.search || url.hash) {
    return null;
  }
  if (url.pathname !== "/" && url.pathname !== "") {
    return null;
  }

  const production = process.env.NODE_ENV === "production";
  if (production) {
    return url.protocol === "https:" ? url.origin : null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }

  return url.origin;
}

export function buildAuthLink(path: "/verify-email" | "/reset-password", token: string) {
  const origin = readTrustedAppOrigin();
  if (!origin || token.length === 0) {
    return null;
  }

  const url = new URL(path, origin);
  url.searchParams.set("token", token);
  return url.toString();
}
