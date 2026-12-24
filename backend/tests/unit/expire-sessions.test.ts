import { describe, expect, it, vi } from "vitest";

import { ExpireSessions } from "../../src/modules/sessions/application/expire-sessions.js";
import type { SessionRepository } from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";

describe("ExpireSessions", () => {
  it("deletes sessions using the server clock", async () => {
    const now = new Date("2026-10-03T12:00:00.000Z");
    const expiredIds = [toSessionId("5QEZBq"), toSessionId("EXPRD1")];
    const deleteExpired = vi.fn().mockResolvedValue(expiredIds);
    const repository: SessionRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      deleteExpired,
    };
    const useCase = new ExpireSessions(repository, { now: () => now });

    await expect(useCase.execute()).resolves.toEqual(expiredIds);
    expect(deleteExpired).toHaveBeenCalledWith(now);
  });
});
