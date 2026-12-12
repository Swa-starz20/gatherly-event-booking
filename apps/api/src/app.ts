import { PrismaClient } from "@prisma/client";
import express, { type ErrorRequestHandler } from "express";
import { accountRoutes, authConfig, authError } from "./auth/accounts.js";
import { eventRoutes } from "./events/events.js";

import { bookingRoutes } from "./bookings/history.js";

const db = new PrismaClient();

export function createApp(env = process.env) {
  const settings = authConfig(env);
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });
  app.use("/api/auth", accountRoutes(db, settings));
  app.use("/api/events", eventRoutes(db, env));
  app.use("/api/bookings", bookingRoutes(db, env));
  const handleAuthError: ErrorRequestHandler = (error: { type?: string }, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed") return authError(res, 400, "INVALID_INPUT");
    if (error.type === "entity.too.large") return authError(res, 413, "PAYLOAD_TOO_LARGE");
    authError(res, 500, "INTERNAL_ERROR");
  };
  app.use(["/api/auth", "/api/events", "/api/bookings"], handleAuthError);
  return app;
}
