import { describe, expect, it, vi } from "vitest";

import type { Database } from "../../src/infrastructure/database/database.js";
import { SessionIdCollisionError } from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { createSession } from "../../src/modules/sessions/domain/session.js";
import { PostgresSessionRepository } from "../../src/modules/sessions/infrastructure/postgres-session-repository.js";

describe("PostgresSessionRepository", () => {
  const session = createSession(
    toSessionId("5QEZBq"),
    new Date("2026-10-02T12:00:00.000Z"),
  );

  it("maps Drizzle-wrapped unique violation errors to SessionIdCollisionError", async () => {
    const driverError = Object.assign(new Error("duplicate key"), {
      code: "23505",
    });
    const drizzleError = new Error("Failed query", { cause: driverError });
    const values = vi.fn().mockRejectedValue(drizzleError);
    const database = {
      insert: vi.fn().mockReturnValue({ values }),
    } as unknown as Database;
    const repository = new PostgresSessionRepository(database);

    await expect(repository.create(session)).rejects.toBeInstanceOf(
      SessionIdCollisionError,
    );
  });

  it("rethrows non-collision database errors", async () => {
    const databaseError = new Error("connection lost");
    const values = vi.fn().mockRejectedValue(databaseError);
    const database = {
      insert: vi.fn().mockReturnValue({ values }),
    } as unknown as Database;
    const repository = new PostgresSessionRepository(database);

    await expect(repository.create(session)).rejects.toBe(databaseError);
  });
});
