import { describe, expect, it, vi } from "vitest";

import { CreateSession } from "../../src/modules/sessions/application/create-session.js";
import type { SessionIdGenerator } from "../../src/modules/sessions/application/session-id-generator.js";
import {
  SessionIdCollisionError,
  type SessionRepository,
} from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { SESSION_TTL_MILLISECONDS } from "../../src/modules/sessions/domain/session.js";

describe("CreateSession", () => {
  it("creates a session that expires exactly 24 hours later", async () => {
    const createdAt = new Date("2026-10-02T12:00:00.000Z");
    const create = vi.fn<SessionRepository["create"]>();
    const useCase = new CreateSession(
      { create, findById: vi.fn(), deleteExpired: vi.fn() },
      { generate: () => toSessionId("5QEZBq") },
      { now: () => createdAt },
    );

    const session = await useCase.execute();

    expect(session.id).toBe("5QEZBq");
    expect(session.createdAt).toEqual(createdAt);
    expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBe(
      SESSION_TTL_MILLISECONDS,
    );
    expect(create).toHaveBeenCalledWith(session);
  });

  it("generates another ID when the database reports a collision", async () => {
    const ids = [toSessionId("AAAAAA"), toSessionId("BBBBBB")];
    const idGenerator: SessionIdGenerator = {
      generate: vi
        .fn<SessionIdGenerator["generate"]>()
        .mockReturnValueOnce(ids[0])
        .mockReturnValueOnce(ids[1]),
    };
    const create = vi
      .fn<SessionRepository["create"]>()
      .mockRejectedValueOnce(new SessionIdCollisionError())
      .mockResolvedValueOnce();
    const useCase = new CreateSession(
      { create, findById: vi.fn(), deleteExpired: vi.fn() },
      idGenerator,
      { now: () => new Date("2026-10-02T12:00:00.000Z") },
    );

    const session = await useCase.execute();

    expect(session.id).toBe("BBBBBB");
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("does not hide non-collision repository failures", async () => {
    const databaseError = new Error("Database unavailable");
    const useCase = new CreateSession(
      {
        create: vi.fn().mockRejectedValue(databaseError),
        findById: vi.fn(),
        deleteExpired: vi.fn(),
      },
      { generate: () => toSessionId("5QEZBq") },
      { now: () => new Date("2026-10-02T12:00:00.000Z") },
    );

    await expect(useCase.execute()).rejects.toBe(databaseError);
  });
});
