import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, expect, it } from "vitest";
import { createApp } from "../app.js";

const db = new PrismaClient();
const secret = "test-only-signing-key-with-more-than-32-bytes";
const app = createApp({ JWT_SECRET: secret, NODE_ENV: "test", BCRYPT_ROUNDS: "4" });
const emails: string[] = [];
const password = "correct-password";
function account() {
  const email = `${randomUUID()}@example.test`;
  emails.push(email);
  return { name: "Test Customer", email, password };
}
const register = (body: object) => request(app).post("/api/auth/register").send(body);
const login = (body: object) => request(app).post("/api/auth/login").send(body);
afterAll(async () => {
  try {
    if (emails.length) await db.user.deleteMany({ where: { email: { in: emails } } });
  } finally {
    await db.$disconnect();
  }
});

it("registers a normalized customer and stores only a bcrypt hash", async () => {
  const data = account();
  const result = await register({ ...data, email: ` ${data.email.toUpperCase()} ` });
  expect(result.status).toBe(201);
  expect(result.body).toEqual({
    user: { id: expect.any(String), name: data.name, email: data.email, role: "CUSTOMER" },
  });
  const saved = await db.user.findUniqueOrThrow({ where: { email: data.email } });
  expect(saved.passwordHash).not.toBe(password);
  expect(await bcrypt.compare(password, saved.passwordHash)).toBe(true);
  expect((await register(data)).status).toBe(409);
});

it("accepts only one concurrent registration for the same email", async () => {
  const data = account();
  const results = await Promise.all([register(data), register(data)]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await db.user.count({ where: { email: data.email } })).toBe(1);
});

it("rejects invalid input, overlong UTF-8 passwords, and injected roles", async () => {
  const data = account();
  for (const overrides of [
    { email: "bad" },
    { password: "short" },
    { password: "é".repeat(37) },
    { role: "ADMIN" },
  ]) {
    expect((await register({ ...data, ...overrides })).status).toBe(400);
  }
  expect(await db.user.count({ where: { email: data.email } })).toBe(0);
});

it("logs in with a normalized email and returns a signed one-hour JWT", async () => {
  const data = account();
  const created = await register(data);
  expect(created.status).toBe(201);
  const result = await login({ email: data.email.toUpperCase(), password });
  expect(result.status).toBe(200);
  expect(result.body).toEqual({ token: expect.any(String), user: created.body.user });
  const claims = jwt.verify(result.body.token, secret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
  expect(claims.sub).toBe(created.body.user.id);
  expect(claims.role).toBe("CUSTOMER");
  expect(claims.exp! - claims.iat!).toBe(3600);
});

it("returns the same invalid-credentials response for unknown email and wrong password", async () => {
  const data = account();
  expect((await register(data)).status).toBe(201);
  const wrong = await login({ email: data.email, password: "wrong-password" });
  const unknown = await login({ email: account().email, password: "wrong-password" });
  expect(wrong.status).toBe(401);
  expect(unknown.status).toBe(401);
  expect(wrong.body).toEqual(unknown.body);
  expect((await login({ email: "bad", password })).status).toBe(400);
});
