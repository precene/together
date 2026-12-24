import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import type { AppConfig } from "../../src/config/env.js";

const config: AppConfig = {
  nodeEnv: "test",
  host: "127.0.0.1",
  port: 4_000,
  frontendOrigin: "http://localhost:3000",
  databaseUrl: "postgresql://postgres:postgres@localhost:5432/code_share_test",
  sessionCleanupIntervalMilliseconds: 60_000,
  trustProxy: 0,
  logLevel: "silent",
};

const app = createApp(config, pino({ level: "silent" }), {
  createSession: {
    execute: async () => {
      throw new Error("Not used by health tests");
    },
  },
  readinessCheck: async () => undefined,
});

describe("health endpoints", () => {
  it("reports that the process is live", async () => {
    const response = await request(app).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok" });
    expect(response.headers["x-request-id"]).toBeTypeOf("string");
  });

  it("reports that the process is ready", async () => {
    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ready" });
  });

  it("reports when a dependency is not ready", async () => {
    const unavailableApp = createApp(config, pino({ level: "silent" }), {
      createSession: {
        execute: async () => {
          throw new Error("Not used by health tests");
        },
      },
      readinessCheck: async () => {
        throw new Error("Database unavailable");
      },
    });

    const response = await request(unavailableApp).get("/health/ready");

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ status: "not_ready" });
  });

  it("returns a structured response for unknown routes", async () => {
    const response = await request(app).get("/missing");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route GET /missing was not found",
      },
    });
  });
});
