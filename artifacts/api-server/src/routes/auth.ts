import { createClient } from "@supabase/supabase-js";
import { Router, type RequestHandler } from "express";
import {
  clearPrivateSessionCookie,
  getPrivateAuthConfig,
  hasPrivateSession,
  requireSameOrigin,
  setPrivateSessionCookie,
} from "../lib/private-auth";

const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 10;
const MAX_TRACKED_IPS = 10_000;

interface LoginRequestBody {
  email?: unknown;
  password?: unknown;
}
interface AuthenticatedResponse {
  authenticated: boolean;
}
interface ErrorResponse {
  error: string;
}
interface FailedLoginWindow {
  attempts: number;
  resetAt: number;
}

const failedLoginsByIp = new Map<string, FailedLoginWindow>();

function getClientIp(req: Parameters<RequestHandler>[0]): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isInvalidCredentialsError(error: { code?: string; message: string }): boolean {
  return error.code?.toLowerCase() === "invalid_credentials" ||
    error.message.trim().toLowerCase() === "invalid login credentials";
}

function pruneExpiredLoginWindows(now: number): void {
  for (const [ip, window] of failedLoginsByIp) {
    if (window.resetAt <= now) failedLoginsByIp.delete(ip);
  }
}

function getRetryAfterSeconds(ip: string, now: number): number | null {
  const window = failedLoginsByIp.get(ip);
  if (!window) return null;
  if (window.resetAt <= now) {
    failedLoginsByIp.delete(ip);
    return null;
  }
  if (window.attempts < MAX_FAILED_LOGINS) return null;
  return Math.max(1, Math.ceil((window.resetAt - now) / 1000));
}

function recordFailedLogin(ip: string, now: number): void {
  const existing = failedLoginsByIp.get(ip);
  if (existing && existing.resetAt > now) {
    existing.attempts += 1;
    return;
  }
  if (failedLoginsByIp.size >= MAX_TRACKED_IPS) {
    const oldestIp = failedLoginsByIp.keys().next().value;
    if (oldestIp) failedLoginsByIp.delete(oldestIp);
  }
  failedLoginsByIp.set(ip, {
    attempts: 1,
    resetAt: now + FAILED_LOGIN_WINDOW_MS,
  });
}

function createSupabaseAuthClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) return null;
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

const login: RequestHandler<
  Record<string, string>,
  AuthenticatedResponse | ErrorResponse,
  LoginRequestBody
> = async (req, res) => {
  const now = Date.now();
  pruneExpiredLoginWindows(now);

  const config = getPrivateAuthConfig();
  const supabase = createSupabaseAuthClient();
  if (!config || !supabase) {
    res.status(503).json({ error: "Authentication is not configured." });
    return;
  }

  const clientIp = getClientIp(req);
  const retryAfterSeconds = getRetryAfterSeconds(clientIp, now);
  if (retryAfterSeconds !== null) {
    res
      .set("Retry-After", String(retryAfterSeconds))
      .status(429)
      .json({ error: "Too many failed login attempts. Try again later." });
    return;
  }

  const email = typeof req.body?.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";
  const password = typeof req.body?.password === "string"
    ? req.body.password
    : "";
  if (!email || !password || email !== config.allowedEmail) {
    recordFailedLogin(clientIp, now);
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      const code = typeof error.code === "string" ? error.code : "unknown";
      console.warn("[auth] Supabase password sign-in failed", {
        status: error.status ?? null,
        code,
        name: error.name,
      });

      if (code.toLowerCase() === "email_not_confirmed") {
        res.status(403).json({
          error: "The company Supabase Auth account needs email confirmation. Check the company inbox or Auth user settings.",
        });
        return;
      }

      if (isInvalidCredentialsError(error)) {
        recordFailedLogin(clientIp, now);
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      res.status(503).json({
        error: "Supabase could not verify sign-in. This does not necessarily mean the password is wrong; check the Replit Console and Supabase settings.",
      });
      return;
    }

    if (data.user?.email?.trim().toLowerCase() !== config.allowedEmail) {
      recordFailedLogin(clientIp, now);
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    failedLoginsByIp.delete(clientIp);
    setPrivateSessionCookie(req, res);
    res.status(200).json({ authenticated: true });
  } catch {
    res.status(503).json({ error: "The sign-in service could not be reached. Try again." });
  }
};

const me: RequestHandler<Record<string, string>, AuthenticatedResponse> = (
  req,
  res,
) => {
  res.status(200).json({ authenticated: hasPrivateSession(req) });
};

const logout: RequestHandler<Record<string, string>, AuthenticatedResponse> = (
  req,
  res,
) => {
  clearPrivateSessionCookie(req, res);
  res.status(200).json({ authenticated: false });
};

/** Mount under /api to expose private email/password sign-in and session checks. */
export const authRouter = Router();
authRouter.post("/auth/login", requireSameOrigin, login);
authRouter.get("/auth/me", me);
authRouter.post("/auth/logout", requireSameOrigin, logout);
export default authRouter;
