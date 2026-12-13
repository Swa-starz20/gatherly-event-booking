export interface User {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
}

export interface Session {
  token: string;
  user: User;
}

export interface EventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
}

export interface Event extends EventSummary {
  pricePaise: number;
  availableSeats: number;
}

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  totalPricePaise: string;
  bookedAt: string;
  status: "CONFIRMED" | "CANCELLED";
  cancelledAt: string | null;
}

export interface HistoryBooking extends Booking {
  event: EventSummary;
}

const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

const errorMessages: Record<string, string> = {
  INVALID_INPUT: "Check the information you entered and try again.",
  INVALID_CREDENTIALS: "Email or password is incorrect.",
  EMAIL_IN_USE: "An account already uses this email.",
  UNAUTHENTICATED: "Your session ended. Please log in again.",
  FORBIDDEN: "You do not have permission to do that.",
  NOT_FOUND: "This item is no longer available.",
  INSUFFICIENT_SEATS: "There are not enough seats left. Check availability and try again.",
  EVENT_CODE_IN_USE: "This event code is already in use.",
  EVENT_HAS_CONFIRMED_BOOKINGS: "Events with confirmed bookings cannot be rescheduled.",
  EVENT_HAS_BOOKINGS: "Events with booking history cannot be deleted.",
  EVENT_STARTED: "This event has already started.",
  BOOKING_CANCELLED: "This booking has already been cancelled.",
  SEAT_LIMIT_EXCEEDED: "Seats could not be restored. Please try again later.",
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(errorMessages[code] ?? "Something went wrong. Please try again.");
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Could not reach Gatherly. Check your connection and try again.";
}

export function apiClient(token?: string, sessionEnded?: () => void) {
  return async function request<T>(
    path: string,
    options: { body?: object; signal?: AbortSignal; method?: "POST" | "PUT" | "DELETE" } = {},
  ): Promise<T> {
    const headers = new Headers({ Accept: "application/json" });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.body) headers.set("Content-Type", "application/json");
    const response = await fetch(base + path, {
      headers,
      method: options.method ?? (options.body ? "POST" : "GET"),
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (response.status === 401 && token) sessionEnded?.();
    if (response.status === 204 && options.method === "DELETE") return undefined as T;
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload === null) {
      throw new ApiError(response.status, payload?.error?.code ?? "INTERNAL_ERROR");
    }
    return payload as T;
  };
}

export type CustomerApi = ReturnType<typeof apiClient>;
