import { PrismaClient } from "@prisma/client";
import express, { type ErrorRequestHandler } from "express";
import { accountRoutes, authConfig, authError } from "./auth/accounts.js";
import { bookingRoutes } from "./bookings/history.js";
import { eventRoutes } from "./events/events.js";
import { authThrottle, browserPolicy, configuredOrigin } from "./security.js";

const db = new PrismaClient();

export function createApp(env = process.env) {
  const settings = authConfig(env);
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", browserPolicy(configuredOrigin(env)));
  if (env.TRUST_PROXY_HOPS && env.TRUST_PROXY_HOPS !== "1") {
    throw new Error("TRUST_PROXY_HOPS must be 1 for a single trusted ingress");
  }
  if (env.TRUST_PROXY_HOPS === "1") app.set("trust proxy", 1);
  if (env.NODE_ENV === "production") {
    app.post(["/api/auth/register", "/api/auth/login"], authThrottle());
  }
  app.use("/api", express.json({ limit: "16kb" }));
  app.get("/api/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });
  app.use("/api/auth", accountRoutes(db, settings));
  app.use("/api/events", eventRoutes(db, env));
  app.use("/api/bookings", bookingRoutes(db, env));
  app.use("/api", (_req, res) => authError(res, 404, "NOT_FOUND"));

  const handleApiError: ErrorRequestHandler = (error: { type?: string }, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.too.large") return authError(res, 413, "PAYLOAD_TOO_LARGE");
    if (
      error instanceof URIError ||
      error.type === "entity.parse.failed" ||
      error.type === "request.size.invalid"
    )
      return authError(res, 400, "INVALID_INPUT");
    if (error.type === "encoding.unsupported" || error.type === "charset.unsupported")
      return authError(res, 415, "UNSUPPORTED_MEDIA_TYPE");
    authError(res, 500, "INTERNAL_ERROR");
  };
  app.use("/api", handleApiError);
  return app;
}
