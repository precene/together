import { describe, expect, it, vi } from "vitest";

import {
  JoinSession,
  SessionExpiredError,
  SessionNotFoundError,
} from "../../src/modules/sessions/application/join-session.js";
import type { SessionRepository } from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { createSession } from "../../src/modules/sessions/domain/session.js";

describe("JoinSession", () => {
  const now = new Date("2026-10-02T12:00:00.000Z");

  it("returns an active session", async () => {
    const session = createSession(toSessionId("5QEZBq"), now);
    const repository: SessionRepository = {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findById: vi.fn().mockResolvedValue(session),
    };
    const useCase = new JoinSession(repository, { now: () => now });

    await expect(useCase.execute(session.id)).resolves.toBe(session);
  });

  it("rejects an unknown session", async () => {
    const repository: SessionRepository = {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
    };
    const useCase = new JoinSession(repository, { now: () => now });

    await expect(useCase.execute(toSessionId("MISS00"))).rejects.toBeInstanceOf(
      SessionNotFoundError,
    );
  });

  it("rejects a session at its exact expiration time", async () => {
    const session = createSession(
      toSessionId("EXPRD1"),
      new Date("2026-10-01T12:00:00.000Z"),
    );
    const repository: SessionRepository = {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findById: vi.fn().mockResolvedValue(session),
    };
    const useCase = new JoinSession(repository, { now: () => now });

    await expect(useCase.execute(session.id)).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
  });
});
