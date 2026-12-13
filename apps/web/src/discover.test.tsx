// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const event = {
  id: "event-id",
  eventCode: "PAPER",
  name: "Paper Moon",
  venue: "Studio Hall",
  category: "Music",
  startsAt: "2099-03-14T08:00:00Z",
  pricePaise: 12550,
  availableSeats: 3,
};
const json = (data: object, status = 200) => new Response(JSON.stringify(data), { status });
const login = () => json({ token: "example", user: { id: "u", name: "Indira", role: "CUSTOMER" } });

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function open(fetch: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <App />
    </MemoryRouter>,
  );
  change("Email", "indira@example.invalid");
  change("Password", "test-password");
  click("Log in");
}

it("announces loading and an empty upcoming list", async () => {
  let finish: (response: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetch = vi
    .fn()
    .mockImplementation((url) => (url === "/api/auth/login" ? login() : pending));
  open(fetch);
  expect(await screen.findByText("Loading events…")).toBeTruthy();
  finish(json({ events: [] }));
  expect(await screen.findByText("No upcoming events")).toBeTruthy();
});

it("sends all active filters together with exact paise and local day boundaries", async () => {
  const fetch = vi
    .fn()
    .mockImplementation((url) => (url === "/api/auth/login" ? login() : json({ events: [event] })));
  open(fetch);
  expect(await screen.findByRole("heading", { name: event.name })).toBeTruthy();
  change("Event name", " Moon ");
  change("Venue", "Studio");
  change("Category", "Music");
  change("From date", "2099-03-01");
  change("To date", "2099-03-31");
  change("Minimum price (₹)", "125.05");
  change("Maximum price (₹)", "124.00");
  click("Apply filters");
  expect((await screen.findByRole("alert")).textContent).toContain("Minimum");
  expect(fetch.mock.calls.some(([url]) => String(url).includes("/search"))).toBe(false);
  change("Maximum price (₹)", "200");
  click("Apply filters");
  await waitFor(() => {
    const search = String(fetch.mock.calls.find(([url]) => String(url).includes("/search"))?.[0]);
    expect(Object.fromEntries(new URL(search, "https://example.invalid").searchParams)).toEqual({
      name: "Moon",
      venue: "Studio",
      category: "Music",
      minPricePaise: "12505",
      maxPricePaise: "20000",
      from: new Date(2099, 2, 1).toISOString(),
      to: new Date(2099, 3, 1, 0, 0, 0, -1).toISOString(),
    });
  });
  click("Clear filters");
  await waitFor(() => expect(fetch.mock.calls.at(-1)?.[0]).toBe("/api/events"));
});

it("blocks sold-out, started and invalid quantities, handles a conflict and confirms a successful retry", async () => {
  let attempts = 0;
  const fetch = vi.fn().mockImplementation((url) => {
    if (url === "/api/auth/login") return login();
    if (url === "/api/events/event-id/book") {
      attempts += 1;
      return attempts === 1
        ? json({ error: { code: "INSUFFICIENT_SEATS" } }, 409)
        : json({ booking: { id: "ref-1", tickets: 2, totalPricePaise: "25100" } }, 201);
    }
    return json({
      events: [
        event,
        { ...event, id: "sold", name: "Sold show", availableSeats: 0 },
        { ...event, id: "past", name: "Past show", startsAt: "2000-01-01T00:00:00Z" },
      ],
    });
  });
  open(fetch);
  expect(
    (await screen.findByRole<HTMLButtonElement>("button", { name: "Sold out" })).disabled,
  ).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Event started" }).disabled).toBe(
    true,
  );
  click("Select tickets for Paper Moon");
  change("Ticket quantity", "4");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Confirm booking" }).disabled).toBe(
    true,
  );
  change("Ticket quantity", "2");
  click("Confirm booking");
  expect((await screen.findByRole("alert")).textContent).toContain("not enough seats");
  click("Confirm booking");
  expect(await screen.findByText("Booking confirmed")).toBeTruthy();
  expect(screen.getByText("ref-1", { exact: false })).toBeTruthy();
  expect(fetch.mock.calls.filter(([url]) => url === "/api/events").length).toBeGreaterThan(1);
  expect(
    fetch.mock.calls
      .filter(([url]) => url === "/api/events/event-id/book")
      .map(([, options]) => JSON.parse(options.body)),
  ).toEqual([{ tickets: 2 }, { tickets: 2 }]);
});

it("clears an invalid session and redirects to login when the protected API rejects it", async () => {
  const fetch = vi
    .fn()
    .mockImplementation((url) =>
      url === "/api/auth/login" ? login() : json({ error: { code: "UNAUTHENTICATED" } }, 401),
    );
  open(fetch);
  expect(await screen.findByText("Your session ended. Please log in again.")).toBeTruthy();
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "My Bookings" })).toBeNull();
});

it("keeps the booking error visible if refreshing removes an event that just started", async () => {
  let started = false;
  const fetch = vi.fn().mockImplementation((url) => {
    if (url === "/api/auth/login") return login();
    if (url === "/api/events/event-id/book") {
      started = true;
      return json({ error: { code: "EVENT_STARTED" } }, 409);
    }
    return json({ events: started ? [] : [event] });
  });
  open(fetch);
  await screen.findByRole("heading", { name: event.name });
  click("Select tickets for Paper Moon");
  click("Confirm booking");
  expect(await screen.findByText("No upcoming events")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("already started");
});

it("keeps advanced filters collapsed initially and shows when they are applied", async () => {
  const fetch = vi
    .fn()
    .mockImplementation((url) => (url === "/api/auth/login" ? login() : json({ events: [event] })));
  open(fetch);
  const filters = await screen.findByText("More filters");
  expect(filters.closest("details")?.open).toBe(false);
  fireEvent.click(filters);
  change("Venue", "Studio");
  click("Apply filters");
  await screen.findByText("More filters (1)");
  expect(fetch.mock.calls.some(([url]) => String(url).includes("venue=Studio"))).toBe(true);
  click("Clear filters");
  await screen.findByText("More filters");
});

it("moves keyboard focus to tickets and the successful booking result", async () => {
  const fetch = vi.fn().mockImplementation((url) => {
    if (url === "/api/auth/login") return login();
    if (url === "/api/events/event-id/book")
      return json({ booking: { id: "ref-2", tickets: 1, totalPricePaise: "12550" } }, 201);
    return json({ events: [event] });
  });
  open(fetch);
  await screen.findByRole("heading", { name: event.name });
  click("Select tickets for Paper Moon");
  expect(document.activeElement).toBe(screen.getByLabelText("Ticket quantity"));
  click("Confirm booking");
  const confirmation = await screen.findByText("Booking confirmed");
  expect(document.activeElement?.contains(confirmation)).toBe(true);
});
