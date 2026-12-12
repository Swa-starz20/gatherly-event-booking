// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { id: "customer", name: "Indira", email: "indira@example.invalid", role: "CUSTOMER" };
const response = (data: object, status = 200) => new Response(JSON.stringify(data), { status });

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it("redirects protected navigation, handles invalid credentials, and signs in and out", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(response({ error: { code: "INVALID_CREDENTIALS" } }, 401))
    .mockResolvedValueOnce(response({ user, token: "test-token" }))
    .mockResolvedValue(response({ events: [] }));
  vi.stubGlobal("fetch", fetch);
  open("/bookings");
  expect(screen.getByRole("heading", { name: "Log in" })).toBeTruthy();
  fill("Email", user.email);
  fill("Password", "test-password");
  const login = screen.getByRole("button", { name: "Log in" });
  fireEvent.click(login);
  expect((await screen.findByRole("alert")).textContent).toContain("Email or password");
  fireEvent.click(login);
  expect(await screen.findByRole("link", { name: "My Bookings" })).toBeTruthy();
  expect(fetch.mock.calls[1]?.[0]).toBe("/api/auth/login");
  expect(window.localStorage.length).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeTruthy();
});

it("registers only customer fields after validating the password", async () => {
  const fetch = vi.fn().mockResolvedValue(response({ user }, 201));
  vi.stubGlobal("fetch", fetch);
  open("/register");
  fill("Name", user.name);
  fill("Email", user.email);
  fill("Password", "short");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect((await screen.findByRole("alert")).textContent).toContain("eight");
  expect(fetch).not.toHaveBeenCalled();
  fill("Password", "test-password");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeTruthy();
  expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({
    name: user.name,
    email: user.email,
    password: "test-password",
  });
});
