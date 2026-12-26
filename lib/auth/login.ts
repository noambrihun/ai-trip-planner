import { createHash } from "node:crypto";
import { consumeRateLimit, releaseRateLimit } from "@/lib/db/rate-limit";
import { createSession } from "@/lib/db/sessions";
import { User } from "@/lib/models/User";
import { verifyPassword } from "@/lib/security/password";
import { connectDB } from "@/lib/db/mongodb";
import { loginFieldErrors, loginSchema, type LoginErrors } from "@/lib/validators/login-form";

const loginIpLimit = 20;
const loginEmailFailureLimit = 5;
const loginWindowMs = 15 * 60 * 1000;
const dummySalt = "AAAAAAAAAAAAAAAAAAAAAA";
const dummyHash = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export type LoginResult =
  | { ok: true; sessionId: string; token: string; username: string }
  | { ok: false; code: "invalid"; fieldErrors: LoginErrors }
  | { ok: false; code: "credentials" | "limited" | "unavailable" };

export async function loginUser(input: {
  email: string;
  password: string;
  ipKey: string;
}): Promise<LoginResult> {
  const parsed = loginSchema.safeParse({
    email: input.email,
    password: input.password,
  });
  if (!parsed.success) {
    return { ok: false, code: "invalid", fieldErrors: loginFieldErrors(parsed.error) };
  }

  const ipLimit = await consumeRateLimit("login-ip", input.ipKey, loginIpLimit, loginWindowMs);
  if (ipLimit === "limited") {
    return { ok: false, code: "limited" };
  }
  if (ipLimit === "unavailable") {
    return { ok: false, code: "unavailable" };
  }

  const emailKey = createHash("sha256").update(`login-email:${parsed.data.email}`).digest("hex");
  const emailLimit = await consumeRateLimit(
    "login-email",
    emailKey,
    loginEmailFailureLimit,
    loginWindowMs,
  );
  if (emailLimit === "limited") {
    return { ok: false, code: "limited" };
  }
  if (emailLimit === "unavailable") {
    return { ok: false, code: "unavailable" };
  }

  try {
    const connection = await connectDB();
    const user = await User.findOne({ email: parsed.data.email }).select(
      "+passwordHash +passwordSalt",
    );
    const passwordMatches = user
      ? await verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)
      : await verifyPassword(parsed.data.password, dummySalt, dummyHash).then(() => false);

    logLoginDiagnostic({
      dbName: connection.connection.name || null,
      userFound: Boolean(user),
      passwordMatched: Boolean(user) && passwordMatches,
    });

    if (!user || !passwordMatches) {
      return { ok: false, code: "credentials" };
    }

    const session = await createSession(user.id);
    await releaseRateLimit("login-email", emailKey);
    return { ok: true, sessionId: session.id, token: session.token, username: user.username };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

function logLoginDiagnostic(input: {
  dbName: string | null;
  userFound: boolean;
  passwordMatched: boolean;
}) {
  if (process.env.LOGIN_DIAGNOSTICS !== "true") {
    return;
  }

  console.info("login_diagnostic", {
    dbName: input.dbName,
    userFound: input.userFound,
    passwordMatched: input.passwordMatched,
  });
}
