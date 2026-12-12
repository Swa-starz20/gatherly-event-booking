import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { authenticate, authError } from "../auth/accounts.js";
import { bookingJson, lockEvent, maxInventory } from "./bookings.js";

class SeatLimitExceeded extends Error {}

export function bookingRoutes(db: PrismaClient, env: NodeJS.ProcessEnv) {
  const router = Router();
  router.use(authenticate(env));

  router.get("/me", async (_req, res) => {
    const { userId } = res.locals.auth as { userId: string };
    const bookings = await db.booking.findMany({
      where: { userId },
      orderBy: [{ bookedAt: "desc" }, { id: "desc" }],
      include: {
        event: {
          select: {
            id: true,
            eventCode: true,
            name: true,
            venue: true,
            category: true,
            startsAt: true,
          },
        },
      },
    });
    res.json({ bookings: bookings.map(bookingJson) });
  });

  router.post("/:id/cancel", async (req, res) => {
    const { id } = req.params;
    const { userId } = res.locals.auth as { userId: string };
    try {
      const result = await db.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({ where: { id } });
        if (!booking) return { status: 404, code: "NOT_FOUND" } as const;
        if (booking.userId !== userId) return { status: 403, code: "FORBIDDEN" } as const;
        const event = await lockEvent(tx, booking.eventId);
        if (!event) return { status: 404, code: "NOT_FOUND" } as const;
        const now = new Date();
        if (event.startsAt <= now) return { status: 409, code: "EVENT_STARTED" } as const;
        const cancelled = await tx.booking.updateManyAndReturn({
          where: { id, userId, status: "CONFIRMED" },
          data: { status: "CANCELLED", cancelledAt: now },
        });
        if (!cancelled.length) return { status: 409, code: "BOOKING_CANCELLED" } as const;
        const restored = await tx.event.updateMany({
          where: { id: event.id, availableSeats: { lte: maxInventory - booking.tickets } },
          data: { availableSeats: { increment: booking.tickets } },
        });
        if (!restored.count) throw new SeatLimitExceeded();
        return { booking: cancelled[0] };
      });
      if ("code" in result && result.code) return authError(res, result.status, result.code);
      res.json({ booking: bookingJson(result.booking) });
    } catch (error) {
      if (error instanceof SeatLimitExceeded) return authError(res, 409, "SEAT_LIMIT_EXCEEDED");
      throw error;
    }
  });

  return router;
}
