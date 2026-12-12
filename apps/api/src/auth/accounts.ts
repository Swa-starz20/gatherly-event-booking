import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcrypt";
import { Router, type RequestHandler, type Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

export const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z
    .string()
    .min(8)
    .refine((value) => Buffer.byteLength(value) <= 72),
});
export const registration = credentials.extend({ name: z.string().trim().min(1).max(100) });
export const publicUser = { id: true, name: true, email: true, role: true } as const;
export function authConfig(env: NodeJS.ProcessEnv) {
  const secret = env.JWT_SECRET;
  const rounds = Number(env.BCRYPT_ROUNDS ?? 12);
  const lifetime = Number(env.JWT_TTL_SECONDS ?? 3600);
  if (
    !secret ||
    secret === "local-only-placeholder-change-before-use" ||
    secret !== secret.trim() ||
    Buffer.byteLength(secret) < 32 ||
    !Number.isInteger(rounds) ||
    rounds < (env.NODE_ENV === "test" ? 4 : 12) ||
    rounds > 15 ||
    !Number.isSafeInteger(lifetime) ||
    lifetime < 1 ||
    lifetime > 86400
  ) {
    throw new Error("Invalid authentication configuration");
  }
  return { secret, rounds, lifetime };
}
export function authError(res: Response, status: number, code: string) {
  res.status(status).json({ error: { code } });
}

export function authenticate(env = process.env): RequestHandler {
  const { secret } = authConfig(env);
  return (req, res, next) => {
    const token = /^Bearer ([^\s]+)$/i.exec(req.get("authorization") ?? "")?.[1];
    if (!token) return authError(res, 401, "UNAUTHENTICATED");
    try {
      const claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
      if (
        typeof claims === "string" ||
        !claims.sub ||
        typeof claims.exp !== "number" ||
        !Number.isFinite(claims.exp) ||
        (claims.role !== "ADMIN" && claims.role !== "CUSTOMER")
      )
        return authError(res, 401, "UNAUTHENTICATED");
      res.locals.auth = { userId: claims.sub, role: claims.role };
    } catch {
      return authError(res, 401, "UNAUTHENTICATED");
    }
    next();
  };
}

export function requireRole(role: Role): RequestHandler {
  return (_req, res, next) => {
    if (!res.locals.auth) return authError(res, 401, "UNAUTHENTICATED");
    if (res.locals.auth.role !== role) return authError(res, 403, "FORBIDDEN");
    next();
  };
}

export async function provisionAdmin(db: PrismaClient, env: NodeJS.ProcessEnv) {
  const input = registration.safeParse({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
  });
  if (!input.success) throw new Error("Invalid administrator configuration");
  const { rounds } = authConfig(env);
  const { password, ...data } = input.data;
  try {
    await db.user.create({
      data: { ...data, passwordHash: await bcrypt.hash(password, rounds), role: "ADMIN" },
    });
    return "created";
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
      throw error;
    const existing = await db.user.findUnique({
      where: { email: data.email },
      select: { role: true },
    });
    if (existing?.role === "ADMIN") return "already-exists";
    if (existing?.role === "CUSTOMER") throw new Error("Refusing to promote an existing customer");
    throw error;
  }
}
export function accountRoutes(db: PrismaClient, settings: ReturnType<typeof authConfig>) {
  const router = Router();
  let dummyHash: Promise<string> | undefined;
  router.post("/register", async (req, res) => {
    const input = registration.safeParse(req.body);
    if (!input.success) return authError(res, 400, "INVALID_INPUT");
    const { password, ...data } = input.data;
    try {
      const user = await db.user.create({
        data: { ...data, passwordHash: await bcrypt.hash(password, settings.rounds) },
        select: publicUser,
      });
      res.status(201).json({ user });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return authError(res, 409, "EMAIL_IN_USE");
      }
      throw error;
    }
  });
  router.post("/login", async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success) return authError(res, 400, "INVALID_INPUT");
    const record = await db.user.findUnique({
      where: { email: input.data.email },
      select: { ...publicUser, passwordHash: true },
    });
    const hash =
      record?.passwordHash ??
      (await (dummyHash ??= bcrypt.hash(randomBytes(32).toString("hex"), settings.rounds)));
    const valid = await bcrypt.compare(input.data.password, hash);
    if (!record || !valid) return authError(res, 401, "INVALID_CREDENTIALS");
    const user = { id: record.id, name: record.name, email: record.email, role: record.role };
    const token = jwt.sign({ role: user.role }, settings.secret, {
      subject: user.id,
      algorithm: "HS256",
      expiresIn: settings.lifetime,
    });
    res.json({ token, user });
  });
  return router;
}
