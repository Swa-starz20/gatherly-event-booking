import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, expect, it } from "vitest";
import * as auth from "./accounts.js";
import { createApp } from "../app.js";

const secret = "test-only-signing-key-with-more-than-32-bytes";
const env = { JWT_SECRET: secret, NODE_ENV: "test", BCRYPT_ROUNDS: "4" };
const db = new PrismaClient();
const admin = {
  name: "Provisioned",
  email: `${randomUUID()}@example.test`,
  password: "admin-test-password",
};
const customerEmail = `${randomUUID()}@example.test`;
afterAll(async () => {
  try {
    await db.user.deleteMany({ where: { email: { in: [admin.email, customerEmail] } } });
  } finally {
    await db.$disconnect();
  }
});

function harness() {
  expect(auth).toHaveProperty("authenticate");
  expect(auth).toHaveProperty("requireRole");
  const app = express();
  app.get("/me", auth.authenticate(env), (_req, res) => res.sendStatus(200));
  app.get("/admin", auth.authenticate(env), auth.requireRole("ADMIN"), (_req, res) =>
    res.sendStatus(200),
  );
  return request(app);
}

it("accepts a valid bearer token and enforces the administrator role", async () => {
  const client = harness();
  const token = (role: string) => jwt.sign({ role }, secret, { subject: "user", expiresIn: 3600 });
  expect((await client.get("/me").set("Authorization", `Bearer ${token("CUSTOMER")}`)).status).toBe(
    200,
  );
  expect(
    (await client.get("/admin").set("Authorization", `Bearer ${token("CUSTOMER")}`)).status,
  ).toBe(403);
  expect((await client.get("/admin").set("Authorization", `Bearer ${token("ADMIN")}`)).status).toBe(
    200,
  );
});

it("rejects missing, malformed, tampered, expired, non-expiring and wrong-algorithm tokens", async () => {
  const client = harness();
  const claims = { role: "ADMIN", sub: "user" };
  const signed = jwt.sign(claims, secret, { expiresIn: 3600 });
  const invalid = [
    "Basic text",
    "Bearer not-a-jwt",
    `Bearer ${signed.slice(0, signed.lastIndexOf(".") + 1)}AAAA`,
    `Bearer ${jwt.sign({ ...claims, exp: 1 }, secret)}`,
    `Bearer ${jwt.sign(claims, secret)}`,
    `Bearer ${jwt.sign(claims, secret, { algorithm: "HS384", expiresIn: 3600 })}`,
  ];
  expect((await client.get("/me")).status).toBe(401);
  for (const value of invalid)
    expect((await client.get("/me").set("Authorization", value)).status).toBe(401);
});

it("fails closed for absent or invalid authentication settings", () => {
  for (const config of [
    {},
    { JWT_SECRET: "short" },
    { ...env, JWT_TTL_SECONDS: "0" },
    { ...env, NODE_ENV: "production" },
  ]) {
    expect(() => createApp(config)).toThrow("Invalid authentication configuration");
    expect(auth).toHaveProperty("authenticate");
    expect(() => auth.authenticate(config)).toThrow("Invalid authentication configuration");
  }
});

it("provisions an admin once, preserves its credentials, and refuses to promote customers", async () => {
  expect(auth).toHaveProperty("provisionAdmin");
  const config = {
    ...env,
    ADMIN_NAME: admin.name,
    ADMIN_EMAIL: admin.email.toUpperCase(),
    ADMIN_PASSWORD: admin.password,
  };
  expect(await auth.provisionAdmin(db, config)).toBe("created");
  expect(await auth.provisionAdmin(db, { ...config, ADMIN_PASSWORD: "changed-password" })).toBe(
    "already-exists",
  );
  const app = request(createApp(env));
  const login = await app
    .post("/api/auth/login")
    .send({ email: admin.email, password: admin.password });
  expect(login.status).toBe(200);
  expect(
    (await harness().get("/admin").set("Authorization", `Bearer ${login.body.token}`)).status,
  ).toBe(200);
  expect(
    (await app.post("/api/auth/register").send({ ...admin, email: customerEmail })).status,
  ).toBe(201);
  await expect(auth.provisionAdmin(db, { ...config, ADMIN_EMAIL: customerEmail })).rejects.toThrow(
    "existing customer",
  );
  expect((await db.user.findUniqueOrThrow({ where: { email: customerEmail } })).role).toBe(
    "CUSTOMER",
  );
  await expect(auth.provisionAdmin(db, env)).rejects.toThrow("Invalid administrator configuration");
});
