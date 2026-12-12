// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const future = "2099-01-02T12:00:00Z";
const row = {
  id: "booking-001",
  userId: "user",
  eventId: "event",
  tickets: 2147483647,
  unitPricePaise: 2147483647,
  totalPricePaise: "4611686014132420609",
  bookedAt: "2035-01-01T12:00:00Z",
  status: "CONFIRMED",
  cancelledAt: null,
  event: {
    id: "event",
    name: "Paper Moon",
    category: "Music",
    venue: "Studio Hall",
    startsAt: future,
  },
};
const json = (data: object, status = 200) => new Response(JSON.stringify(data), { status });

async function open(fetch: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <App />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "indira@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
  await screen.findByRole("heading", { name: "Discover events" });
  fireEvent.click(screen.getByRole("link", { name: "My Bookings" }));
}

function setup(rows: object[], cancellationStatus = 200) {
  let current = rows;
  return vi.fn().mockImplementation((url) => {
    if (url === "/api/auth/login")
      return json({ token: "test", user: { id: "user", name: "Indira", role: "CUSTOMER" } });
    if (url === "/api/bookings/me") return json({ bookings: current });
    if (url === "/api/bookings/booking-001/cancel") {
      if (cancellationStatus !== 200)
        return json({ error: { code: "EVENT_STARTED" } }, cancellationStatus);
      const cancelled = { ...row, status: "CANCELLED", cancelledAt: future };
      current = [cancelled];
      return json({ booking: cancelled });
    }
    return json({ events: [] });
  });
}

it("shows exact historical paise and disables cancelled and started bookings", async () => {
  await open(
    setup([
      row,
      {
        ...row,
        id: "booking-002",
        totalPricePaise: "1255",
        status: "CANCELLED",
        cancelledAt: future,
      },
      {
        ...row,
        id: "booking-003",
        totalPricePaise: "999",
        event: { ...row.event, startsAt: "2000-01-01T00:00:00Z" },
      },
    ]),
  );
  expect(await screen.findByText("₹46,11,68,60,14,13,24,206.09")).toBeTruthy();
  expect(screen.getByText("₹12.55")).toBeTruthy();
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Cancel booking booking-001" }).disabled,
  ).toBe(false);
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Cancel booking booking-002" }).disabled,
  ).toBe(true);
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Cancel booking booking-003" }).disabled,
  ).toBe(true);
});

it("requires explicit confirmation, refreshes after cancellation and announces success", async () => {
  const fetch = setup([row]);
  await open(fetch);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel booking booking-001" }));
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/cancel"))).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Keep booking" }));
  expect(screen.queryByRole("button", { name: "Confirm cancellation" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel booking booking-001" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect(await screen.findByText("Booking cancelled.")).toBeTruthy();
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Cancel booking booking-001" })
        .disabled,
    ).toBe(true),
  );
  expect(fetch.mock.calls.filter(([url]) => url === "/api/bookings/me")).toHaveLength(2);
  expect(fetch.mock.calls.find(([url]) => String(url).endsWith("/cancel"))?.[1].method).toBe(
    "POST",
  );
});

it("shows an empty history and reports server-side eligibility conflicts", async () => {
  await open(setup([]));
  expect(await screen.findByText("No bookings yet")).toBeTruthy();
  cleanup();
  await open(setup([row], 409));
  fireEvent.click(await screen.findByRole("button", { name: "Cancel booking booking-001" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  expect((await screen.findByRole("alert")).textContent).toContain("already started");
  expect(screen.queryByText("Booking cancelled.")).toBeNull();
});
