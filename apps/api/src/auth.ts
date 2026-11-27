import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthUser } from "@forgemini/shared";

const AUTH_SECRET = process.env.AUTH_SECRET || "forgemini_workshop_secret_2026";
const TOKEN_TTL_SEC = 60 * 60 * 24; // 24h

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64Url(input: string): Buffer {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const norm = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(norm, "base64");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function signToken(user: AuthUser): string {
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SEC;
  const payload = toBase64Url(JSON.stringify({ ...user, exp }));
  const body = `${header}.${payload}`;
  const sig = toBase64Url(crypto.createHmac("sha256", AUTH_SECRET).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const body = `${header}.${payload}`;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(body).digest();
    const actualSig = fromBase64Url(sig);
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }
    const decoded = JSON.parse(fromBase64Url(payload).toString("utf8")) as AuthUser & { exp?: number };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!decoded.id || !decoded.email || !decoded.role) return null;
    return {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  return auth.slice(7).trim() || null;
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const user = verifyToken(token);
    if (user) req.user = user;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const user = token ? verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const user = token ? verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (user.role !== "admin") {
    res.status(403).json({ error: "Admin role required" });
    return;
  }
  req.user = user;
  next();
}
