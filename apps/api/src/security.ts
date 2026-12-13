import type { RequestHandler } from "express";
import { authError } from "./auth/accounts.js";

export function configuredOrigin(env: NodeJS.ProcessEnv) {
  const value = env.WEB_ORIGIN;
  if (!value) return undefined;
  const origin = URL.parse(value);
  if (
    !origin ||
    origin.origin !== value ||
    (origin.protocol !== "https:" && (env.NODE_ENV === "production" || origin.protocol !== "http:"))
  ) {
    throw new Error("WEB_ORIGIN must be an exact origin and use HTTPS in production");
  }
  return value;
}

export function browserPolicy(origin?: string): RequestHandler {
  return (req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");
    if (!origin) return next();
    res.vary("Origin");
    const requestedOrigin = req.get("Origin");
    if (!requestedOrigin) return next();
    if (requestedOrigin !== origin) return authError(res, 403, "ORIGIN_NOT_ALLOWED");
    res.set("Access-Control-Allow-Origin", origin);
    if (req.method !== "OPTIONS") return next();
    res.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.status(204).end();
  };
}

export function authThrottle(): RequestHandler {
  const windowMs = 60_000;
  const limit = 30;
  const maxSources = 4096;
  const attempts = new Map<string, number>();
  let resetAt = 0;

  return (req, res, next) => {
    const now = Date.now();
    if (now >= resetAt) {
      attempts.clear();
      resetAt = now + windowMs;
    }
    const source = req.ip ?? "unknown";
    const count = attempts.get(source) ?? 0;
    if (count >= limit || (count === 0 && attempts.size >= maxSources)) {
      res.set("Retry-After", String(Math.ceil((resetAt - now) / 1000)));
      return authError(res, 429, "TOO_MANY_REQUESTS");
    }
    attempts.set(source, count + 1);
    next();
  };
}
