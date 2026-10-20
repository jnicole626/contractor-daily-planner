import { Router, type RequestHandler } from "express";
import {
  clearPrivateSessionCookie,
  getPrivateAuthConfig,
  hasPrivateSession,
  requireSameOrigin,
  setPrivateSessionCookie,
  verifyPrivatePassword,
} from "../lib/private-auth";

const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 10;
const MAX_TRACKED_IPS = 10_000;

interface LoginRequestBody {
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
  // req.ip respects Express's trust-proxy setting when the application enables
  // it, while defaulting to the remote address for local development.
  return req.ip || req.socket.remoteAddress || "unknown";
}

function pruneExpiredLoginWindows(now: number): void {
  for (const [ip, window] of failedLoginsByIp) {
    if (window.resetAt <= now) {
      failedLoginsByIp.delete(ip);
    }
  }
}

function getRetryAfterSeconds(ip: string, now: number): number | null {
  const window = failedLoginsByIp.get(ip);
  if (!window) {
    return null;
  }

  if (window.resetAt <= now) {
    failedLoginsByIp.delete(ip);
    return null;
  }

  if (window.attempts < MAX_FAILED_LOGINS) {
    return null;
  }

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
    if (oldestIp) {
      failedLoginsByIp.delete(oldestIp);
    }
  }

  failedLoginsByIp.set(ip, {
    attempts: 1,
    resetAt: now + FAILED_LOGIN_WINDOW_MS,
  });
}

const login: RequestHandler<
  Record<string, string>,
  AuthenticatedResponse | ErrorResponse,
  LoginRequestBody
> = (req, res) => {
  const now = Date.now();
  pruneExpiredLoginWindows(now);

  if (!getPrivateAuthConfig()) {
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

  if (typeof req.body?.password !== "string") {
    recordFailedLogin(clientIp, now);
    res.status(400).json({ error: "A password is required." });
    return;
  }

  if (!verifyPrivatePassword(req.body.password)) {
    recordFailedLogin(clientIp, now);
    res.status(401).json({ error: "Invalid credentials." });
    return;
  }

  failedLoginsByIp.delete(clientIp);
  setPrivateSessionCookie(req, res);
  res.status(200).json({ authenticated: true });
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

/** Mount under /api to expose /api/auth/login, /api/auth/me, and /api/auth/logout. */
export const authRouter = Router();
authRouter.post("/auth/login", requireSameOrigin, login);
authRouter.get("/auth/me", me);
authRouter.post("/auth/logout", requireSameOrigin, logout);

export default authRouter;
