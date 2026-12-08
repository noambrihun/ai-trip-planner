import { createHash, randomBytes } from "node:crypto";
import { readCurrentUser } from "@/lib/auth/current-user";

const requesterCookieName = "trip_requester";
const requesterIdPattern = /^[A-Za-z0-9_-]{43}$/;

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function firstAddress(value: string | null) {
  const address = value?.split(",")[0]?.trim() ?? "";
  return address.length > 0 ? address : null;
}

export async function readClientRateLimitKey() {
  const address = await readTrustedClientAddress();
  return hashValue(`rate:${address}`);
}

async function readTrustedClientAddress() {
  try {
    const { headers } = await import("next/headers");
    const headerList = await headers();
    const vercelAddress = firstAddress(headerList.get("x-vercel-forwarded-for"));
    if (vercelAddress) {
      return vercelAddress;
    }

    const realAddress = headerList.get("x-real-ip")?.trim();
    if (realAddress) {
      return realAddress;
    }

    if (process.env.VERCEL) {
      return "unknown";
    }

    return firstAddress(headerList.get("x-forwarded-for")) ?? "local";
  } catch {
    return "local";
  }
}

export async function readOwnerKey() {
  const userId = await readAuthenticatedUserId();
  if (userId) {
    return `user:${userId}`;
  }

  const guestId = await readOrCreateGuestId();
  return `guest:${guestId}`;
}

export async function readAuthenticatedUserId(): Promise<string | null> {
  try {
    const user = await readCurrentUser();
    return user?.userId ?? null;
  } catch {
    return null;
  }
}

async function readOrCreateGuestId() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const existing = store.get(requesterCookieName)?.value ?? "";
  if (requesterIdPattern.test(existing)) {
    return existing;
  }

  const created = randomBytes(32).toString("base64url");
  store.set(requesterCookieName, created, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return created;
}
