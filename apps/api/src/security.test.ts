import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "./app.js";

const secret = randomBytes(32).toString("hex");
const env = { NODE_ENV: "production", JWT_SECRET: secret };
const allowed = "https://gatherly.example";
const token = jwt.sign({ role: "CUSTOMER" }, secret, { subject: "fixture", expiresIn: 120 });

it("only allows the configured HTTPS browser origin and negotiates authenticated writes", async () => {
  expect(() => createApp({ ...env, WEB_ORIGIN: "http://gatherly.example" })).toThrow();
  const app = request(createApp({ ...env, WEB_ORIGIN: allowed }));
  const preflight = await app
    .options("/api/events/id")
    .set("Origin", allowed)
    .set("Access-Control-Request-Method", "PUT")
    .set("Access-Control-Request-Headers", "authorization,content-type");
  expect(preflight.status).toBe(204);
  expect(preflight.headers["access-control-allow-origin"]).toBe(allowed);
  expect(preflight.headers["access-control-allow-methods"]).toContain("PUT");
  expect(preflight.headers["access-control-allow-headers"]).toMatch(/authorization/i);
  expect(preflight.headers["access-control-allow-credentials"]).toBeUndefined();
  expect(preflight.headers.vary).toContain("Origin");

  const denied = await app.options("/api/events/id").set("Origin", allowed + ".invalid");
  expect(denied.status).toBe(403);
  expect(denied.headers["access-control-allow-origin"]).toBeUndefined();

  const unauthorized = await app.get("/api/bookings/me").set("Origin", allowed);
  expect(unauthorized.status).toBe(401);
  expect(unauthorized.headers["access-control-allow-origin"]).toBe(allowed);
  expect(
    (await request(createApp(env)).get("/api/health").set("Origin", allowed)).headers[
      "access-control-allow-origin"
    ],
  ).toBeUndefined();
});

it("bounds JSON bodies, uses safe API errors and preserves role protection", async () => {
  const app = request(createApp(env));
  const oversized = await app.post("/api/auth/register").send({ name: "a".repeat(17_000) });
  expect(oversized.status).toBe(413);
  expect(oversized.body).toEqual({ error: { code: "PAYLOAD_TOO_LARGE" } });
  const malformed = await app
    .post("/api/health")
    .set("Content-Type", "application/json")
    .send("{broken");
  expect(malformed.status).toBe(400);
  expect(malformed.body).toEqual({ error: { code: "INVALID_INPUT" } });
  expect(malformed.headers["x-powered-by"]).toBeUndefined();
  expect(malformed.headers["x-content-type-options"]).toBe("nosniff");
  const unknown = await app.get("/api/missing");
  expect(unknown.status).toBe(404);
  expect(unknown.body).toEqual({ error: { code: "NOT_FOUND" } });
  const forbidden = await app.post("/api/events").set("Authorization", `Bearer ${token}`).send({});
  expect(forbidden.status).toBe(403);
  const forbiddenSeats = await app
    .post("/api/events/id/add-seats")
    .set("Authorization", `Bearer ${token}`)
    .send({});
  expect(forbiddenSeats.status).toBe(403);
  const forged = await app.get("/api/events").set("Authorization", `Bearer ${token}x`);
  expect(forged.status).toBe(401);
});

it("limits production login and registration attempts despite spoofed forwarding headers", async () => {
  const app = request(createApp(env));
  for (let index = 0; index < 30; index += 1) {
    const response = await app
      .post("/api/auth/login")
      .set("X-Forwarded-For", `192.0.2.${index + 1}`)
      .send({});
    expect(response.status).toBe(400);
  }
  const limited = await app
    .post("/api/auth/register")
    .set("X-Forwarded-For", "192.0.2.99")
    .send({});
  expect(limited.status).toBe(429);
  expect(limited.body).toEqual({ error: { code: "TOO_MANY_REQUESTS" } });
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  expect((await app.get("/api/health")).status).toBe(200);
});
