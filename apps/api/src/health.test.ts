import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

describe("GET /api/health", () => {
  it("reports that the API process is responsive", async () => {
    const response = await request(
      createApp({ JWT_SECRET: "test-only-health-secret-over-32-bytes" }),
    ).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
