import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";

const cookieName = "__Host-workdesk";
const lifetime = 8 * 60 * 60_000;
const limitWindow = 10 * 60_000;
let windowEnds = 0;
let attempts = 0;
const digest = (value: string) => createHash("sha256").update(value).digest();

function ownerPassword() {
  const value = process.env.WORKDESK_OWNER_PASSWORD;
  return value && value.length >= 16 && value.length <= 256 ? value : undefined;
}

export function usePrivateAuth() {
  return !process.env.CLERK_SECRET_KEY || Boolean(process.env.WORKDESK_OWNER_PASSWORD);
}

let signingKey: Buffer | undefined;
let signingPassword: string | undefined;
function sign(body: string, password: string) {
  if (!signingKey || signingPassword !== password) {
    signingKey = scryptSync(password, "workdesk-session-v1", 32);
    signingPassword = password;
  }
  return createHmac("sha256", signingKey).update("workdesk-owner-session:").update(body).digest();
}

export function privateOwner(req: Request) {
  const password = ownerPassword();
  const cookie = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(cookieName + "="));
  if (!password || !cookie) return false;
  const token = cookie.slice(cookieName.length + 1);
  const match = /^(\d{13}\.[a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const expiry = Number(match[1]!.split(".")[0]);
  const now = Date.now();
  return expiry > now && expiry <= now + lifetime &&
    timingSafeEqual(Buffer.from(match[2]!, "hex"), sign(match[1]!, password));
}

function sameOrigin(req: Request) {
  if (req.get("sec-fetch-site") === "same-origin") return true;
  if (req.get("sec-fetch-site")) return false;
  const origin = req.get("origin");
  const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() || req.get("host");
  return Boolean(origin && host && origin === `https://${host}`);
}

export const protectPrivateWrites: RequestHandler = (req, res, next) => {
  if (usePrivateAuth() && !["GET", "HEAD", "OPTIONS"].includes(req.method) && !sameOrigin(req)) {
    res.status(403).json({ error: "Use the Workdesk page to submit this request." });
    return;
  }
  next();
};

const cookieOptions = { httpOnly: true, secure: true, sameSite: "strict", path: "/" } as const;

export function getPrivateSession(req: Request, res: Response) {
  res.set("Cache-Control", "no-store").json({
    mode: usePrivateAuth() ? "private" : "clerk",
    configured: Boolean(ownerPassword()),
    signedIn: usePrivateAuth() && privateOwner(req),
  });
}

export function privateLogin(req: Request, res: Response) {
  res.set("Cache-Control", "no-store");
  const password = ownerPassword();
  if (!usePrivateAuth() || !password) {
    res.status(503).json({ error: "Private Workdesk sign-in is waiting for the owner password." });
    return;
  }

  const now = Date.now();
  if (now >= windowEnds) {
    windowEnds = now + limitWindow;
    attempts = 0;
  }
  if (attempts >= 12) {
    res.set("Retry-After", String(Math.ceil((windowEnds - now) / 1000))).status(429).json({ error: "Too many attempts. Try again in a few minutes." });
    return;
  }
  const input: unknown = req.body?.password;
  if (typeof input !== "string" || input.length > 256 || !timingSafeEqual(digest(input), digest(password))) {
    attempts++;
    res.status(401).json({ error: "That Workdesk password is incorrect." });
    return;
  }

  attempts = 0;
  const body = `${now + lifetime}.${randomBytes(16).toString("hex")}`;
  res.cookie(cookieName, `${body}.${sign(body, password).toString("hex")}`, { ...cookieOptions, maxAge: lifetime }).json({ signedIn: true });
}

export function privateLogout(_req: Request, res: Response) {
  res.set("Cache-Control", "no-store").clearCookie(cookieName, cookieOptions).json({ signedIn: false });
}
