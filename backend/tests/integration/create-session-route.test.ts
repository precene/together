import pino from "pino";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import type { AppConfig } from "../../src/config/env.js";
import { createSession } from "../../src/modules/sessions/domain/session.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";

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

describe("POST /api/sessions", () => {
  it("creates a session through the application use case", async () => {
    const session = createSession(
      toSessionId("5QEZBq"),
      new Date("2026-10-02T12:00:00.000Z"),
    );
    const execute = vi.fn().mockResolvedValue(session);
    const app = createApp(config, pino({ level: "silent" }), {
      createSession: { execute },
      readinessCheck: async () => undefined,
    });

    const response = await request(app).post("/api/sessions");

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      sessionId: "5QEZBq",
      createdAt: "2026-10-02T12:00:00.000Z",
      expiresAt: "2026-10-03T12:00:00.000Z",
    });
    expect(execute).toHaveBeenCalledOnce();
  });
});
