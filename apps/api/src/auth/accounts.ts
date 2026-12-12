import { randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import { Router, type Response } from "express";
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
