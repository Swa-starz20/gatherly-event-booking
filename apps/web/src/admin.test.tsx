// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const row = {
  id: "event-1",
  eventCode: "NIGHT",
  name: "Night Market",
  venue: "Juniper Hall",
  category: "Culture",
  startsAt: "2099-04-11T18:30:00.000Z",
  pricePaise: 12550,
  availableSeats: 24,
};
const json = (data: object, status = 200) => new Response(JSON.stringify(data), { status });
function open(role: "ADMIN" | "CUSTOMER" = "ADMIN", path = "/admin/events") {
  const fetch = vi.fn().mockImplementation((url, options) => {
    if (url === "/api/auth/login")
      return json({ token: "test", user: { id: "u", name: "Nia", role } });
    if (options?.method === "DELETE") return json({ error: { code: "EVENT_HAS_BOOKINGS" } }, 409);
    if (options?.method !== "GET")
      return json({ event: row }, options?.method === "POST" && url === "/api/events" ? 201 : 200);
    return json({ events: [row] });
  });
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nia@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
  return fetch;
}
it("lets administrators navigate to management and rejects customers and guests", async () => {
  open("ADMIN", "/login");
  await screen.findByRole("heading", { name: "Discover events" });
  expect(await screen.findByRole("link", { name: "Manage Events" })).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Manage Events" }));
  expect(await screen.findByRole("heading", { name: "Manage events" })).toBeTruthy();
  cleanup();
  vi.unstubAllGlobals();
  const customer = open("CUSTOMER");
  expect(await screen.findByText("Administrator access is required.")).toBeTruthy();
  expect(customer.mock.calls.some(([url]) => String(url).startsWith("/api/events"))).toBe(false);
  cleanup();
  render(
    <MemoryRouter initialEntries={["/admin/events"]}>
      <App />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeTruthy();
});
it("creates with exact paise/local time, excludes inventory on edit, adds seats, and retains failed deletion", async () => {
  const fetch = open();
  expect(await screen.findByText("NIGHT")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Create event" }));
  fireEvent.change(screen.getByLabelText("Event code"), { target: { value: "GALAXY" } });
  fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "Galaxy Night" } });
  fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "River Hall" } });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Music" } });
  fireEvent.change(screen.getByLabelText("Date and time"), {
    target: { value: "2099-04-11T18:30" },
  });
  fireEvent.change(screen.getByLabelText("Ticket price (₹)"), { target: { value: "125.05" } });
  fireEvent.change(screen.getByLabelText("Available seats"), { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Save event" }));
  await waitFor(() =>
    expect(fetch.mock.calls.some(([url, o]) => url === "/api/events" && o?.method === "POST")).toBe(
      true,
    ),
  );
  await screen.findByText("Event created.");
  const create = fetch.mock.calls.find(([url, o]) => url === "/api/events" && o?.method === "POST");
  expect(JSON.parse(create?.[1].body)).toEqual({
    eventCode: "GALAXY",
    name: "Galaxy Night",
    venue: "River Hall",
    category: "Music",
    startsAt: new Date(2099, 3, 11, 18, 30).toISOString(),
    pricePaise: 12505,
    availableSeats: 20,
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit Night Market" }));
  expect((screen.getByLabelText("Available seats") as HTMLInputElement).value).toBe("24");
  fireEvent.change(screen.getByLabelText("Event name"), {
    target: { value: "Night Market Revue" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Event updated.");
  const edit = fetch.mock.calls.find(
    ([url, o]) => String(url) === "/api/events/event-1" && o?.method === "PUT",
  );
  expect(JSON.parse(edit?.[1].body)).toEqual({
    eventCode: "NIGHT",
    name: "Night Market Revue",
    venue: "Juniper Hall",
    category: "Culture",
    startsAt: row.startsAt,
    pricePaise: 12550,
  });
  fireEvent.click(screen.getByRole("button", { name: "Add seats to Night Market" }));
  fireEvent.change(screen.getByLabelText("Seats to add"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Add seats" }));
  await screen.findByText("Seats added.");
  expect(
    fetch.mock.calls.some(
      ([url, o]) =>
        String(url) === "/api/events/event-1/add-seats" && JSON.parse(o.body).seats === 5,
    ),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete Night Market" }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(fetch.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
  await screen.findByRole("alert");
  expect(screen.getByText("NIGHT")).toBeTruthy();
});
it("validates administrator forms and reports booking history deletion conflicts", async () => {
  const fetch = open();
  expect(await screen.findByText("NIGHT")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Create event" }));
  fireEvent.change(screen.getByLabelText("Event code"), { target: { value: "BAD" } });
  fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "Bad" } });
  fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Hall" } });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Music" } });
  fireEvent.change(screen.getByLabelText("Date and time"), {
    target: { value: "2000-01-01T00:00" },
  });
  fireEvent.change(screen.getByLabelText("Ticket price (₹)"), { target: { value: "0.001" } });
  fireEvent.change(screen.getByLabelText("Available seats"), { target: { value: "-2" } });
  fireEvent.click(screen.getByRole("button", { name: "Save event" }));
  expect((await screen.findByRole("alert")).textContent).toContain("future");
  expect(fetch.mock.calls.some(([url, o]) => url === "/api/events" && o?.method === "POST")).toBe(
    false,
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete Night Market" }));
  fireEvent.click(await screen.findByRole("button", { name: "Confirm delete" }));
  await screen.findByText("Events with booking history cannot be deleted.");
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Keep event" }).disabled).toBe(
      false,
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep event" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("NIGHT")).toBeTruthy();
});
