import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type {
  CookieOptions,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";

const SESSION_COOKIE_NAME = "private_session";
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const SESSION_VERSION = "v1";

export interface PrivateAuthConfig {
  password: string;
  sessionSecret: string;
}

interface SessionPayload {
  expiresAt: number;
}

interface ErrorResponse {
  error: string;
}

/**
 * Reads the required configuration at request time. This avoids caching a secret
 * value and keeps configuration access in one auditable place.
 */
export function getPrivateAuthConfig(): PrivateAuthConfig | null {
  const password = process.env.APP_PASSWORD;
  const sessionSecret = process.env.SESSION_SECRET;

  if (!password || !sessionSecret) {
    return null;
  }

  return { password, sessionSecret };
}

/**
 * Compares fixed-length SHA-256 digests so a length mismatch does not reveal
 * timing information about the configured password.
 */
export function verifyPrivatePassword(password: string): boolean {
  const config = getPrivateAuthConfig();
  if (!config) {
    return false;
  }

  const suppliedDigest = createHash("sha256").update(password, "utf8").digest();
  const configuredDigest = createHash("sha256")
    .update(config.password, "utf8")
    .digest();

  return timingSafeEqual(suppliedDigest, configuredDigest);
}

function signSession(payload: string, sessionSecret: string): string {
  return createHmac("sha256", sessionSecret)
    .update(payload)
    .digest("base64url");
}

function safeSignatureEquals(actual: string, expected: string): boolean {
  if (actual.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(actual, "utf8"),
    Buffer.from(expected, "utf8"),
  );
}

function parseSession(
  value: string,
  sessionSecret: string,
): SessionPayload | null {
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== SESSION_VERSION) {
    return null;
  }

  const [, expiresAtString, signature] = parts;
  if (!/^\d{13}$/.test(expiresAtString)) {
    return null;
  }

  const expiresAt = Number(expiresAtString);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    return null;
  }

  const payload = `${SESSION_VERSION}.${expiresAtString}`;
  const expectedSignature = signSession(payload, sessionSecret);
  if (!safeSignatureEquals(signature, expectedSignature)) {
    return null;
  }

  return { expiresAt };
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) {
    return null;
  }

  for (const rawCookie of header.split(";")) {
    const separator = rawCookie.indexOf("=");
    if (separator < 1) {
      continue;
    }

    const cookieName = rawCookie.slice(0, separator).trim();
    if (cookieName !== name) {
      continue;
    }

    try {
      return decodeURIComponent(rawCookie.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }

  return null;
}

/** Returns true only for a valid, unexpired HMAC-signed session cookie. */
export function hasPrivateSession(req: Request): boolean {
  const config = getPrivateAuthConfig();
  const session = readCookie(req, SESSION_COOKIE_NAME);

  return Boolean(
    config && session && parseSession(session, config.sessionSecret),
  );
}

function isSecureCookieContext(req: Request): boolean {
  const forwardedProtocol = req
    .get("x-forwarded-proto")
    ?.split(",", 1)[0]
    ?.trim()
    .toLowerCase();

  // A production deployment must use HTTPS. Preview hosts commonly set one of
  // these environment variables; inspecting x-forwarded-proto covers proxies
  // that do not expose a provider-specific preview variable.
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "preview" ||
    process.env.NETLIFY_CONTEXT === "deploy-preview" ||
    forwardedProtocol === "https" ||
    req.secure
  );
}

function sessionCookieOptions(req: Request): CookieOptions {
  const secure = isSecureCookieContext(req);

  return {
    httpOnly: true,
    maxAge: SESSION_DURATION_MS,
    path: "/",
    sameSite: secure ? "none" : "lax",
    secure,
  };
}

/** Issues an eight-hour, HttpOnly, HMAC-signed session cookie. */
export function setPrivateSessionCookie(req: Request, res: Response): void {
  const config = getPrivateAuthConfig();
  if (!config) {
    throw new Error("Private authentication is not configured.");
  }

  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const payload = `${SESSION_VERSION}.${expiresAt}`;
  const signature = signSession(payload, config.sessionSecret);

  res.cookie(
    SESSION_COOKIE_NAME,
    `${payload}.${signature}`,
    sessionCookieOptions(req),
  );
}

/** Clears the session cookie using the same transport attributes used to set it. */
export function clearPrivateSessionCookie(req: Request, res: Response): void {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions(req);
  res.clearCookie(SESSION_COOKIE_NAME, options);
}

function normaliseOrigin(value: string): string | null {
  try {
    const origin = new URL(value);
    if (origin.protocol !== "http:" && origin.protocol !== "https:") {
      return null;
    }
    return origin.origin;
  } catch {
    return null;
  }
}

function expectedOrigin(req: Request): string | null {
  const configuredOrigin = process.env.APP_ORIGIN;
  if (configuredOrigin) {
    return normaliseOrigin(configuredOrigin);
  }

  const host = req.get("host");
  if (!host) {
    return null;
  }

  const protocol =
    req.get("x-forwarded-proto")?.split(",", 1)[0]?.trim().toLowerCase() ===
    "https"
      ? "https"
      : req.secure
        ? "https"
        : "http";

  return normaliseOrigin(`${protocol}://${host}`);
}

/**
 * Rejects cross-site unsafe requests. This is required because secure preview
 * cookies use SameSite=None so that an HTTPS preview can retain its session.
 */
export const requireSameOrigin: RequestHandler = (
  req: Request,
  res: Response<ErrorResponse>,
  next: NextFunction,
): void => {
  const origin = req.get("origin");
  const expected = expectedOrigin(req);

  if (!origin || !expected || origin !== expected) {
    res.status(403).json({ error: "Cross-site requests are not allowed." });
    return;
  }

  next();
};

/**
 * Guards private business routes. Unsafe methods additionally require a
 * same-origin browser request, protecting authenticated cookie mutations from
 * CSRF even when SameSite=None is used on HTTPS preview/production hosts.
 */
export const requirePrivateAuth: RequestHandler = (
  req: Request,
  res: Response<ErrorResponse>,
  next: NextFunction,
): void => {
  if (!getPrivateAuthConfig()) {
    res.status(503).json({ error: "Authentication is not configured." });
    return;
  }

  if (!/^(GET|HEAD|OPTIONS)$/i.test(req.method)) {
    const origin = req.get("origin");
    const expected = expectedOrigin(req);
    if (!origin || !expected || origin !== expected) {
      res.status(403).json({ error: "Cross-site requests are not allowed." });
      return;
    }
  }

  if (!hasPrivateSession(req)) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }

  next();
};
