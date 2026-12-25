import { describe, expect, it, vi } from "vitest";

import type { Database } from "../../src/infrastructure/database/database.js";
import { SessionIdCollisionError } from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { createSession } from "../../src/modules/sessions/domain/session.js";
import { MysqlSessionRepository } from "../../src/modules/sessions/infrastructure/mysql-session-repository.js";

describe("MysqlSessionRepository", () => {
  const session = createSession(
    toSessionId("5QEZBq"),
    new Date("2026-10-02T12:00:00.000Z"),
  );

  it("maps Drizzle-wrapped ER_DUP_ENTRY errors to SessionIdCollisionError", async () => {
    const driverError = Object.assign(new Error("Duplicate entry"), {
      code: "ER_DUP_ENTRY",
      errno: 1062,
    });
    const drizzleError = new Error("Failed query", { cause: driverError });
    const values = vi.fn().mockRejectedValue(drizzleError);
    const database = {
      insert: vi.fn().mockReturnValue({ values }),
    } as unknown as Database;
    const repository = new MysqlSessionRepository(database);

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
    const repository = new MysqlSessionRepository(database);

    await expect(repository.create(session)).rejects.toBe(databaseError);
  });

  it("deletes expired sessions inside a transaction and returns their IDs", async () => {
    const deleteWhere = vi.fn().mockResolvedValue(undefined);
    const selectWhere = vi
      .fn()
      .mockResolvedValue([{ id: "5QEZBq" }, { id: "Ab12Cd" }]);
    const tx = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({ where: selectWhere }),
      }),
      delete: vi.fn().mockReturnValue({ where: deleteWhere }),
    };
    const database = {
      transaction: vi.fn(async (callback: (t: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as Database;
    const repository = new MysqlSessionRepository(database);

    const deletedIds = await repository.deleteExpired(
      new Date("2026-10-03T12:00:00.000Z"),
    );

    expect(deletedIds).toEqual([toSessionId("5QEZBq"), toSessionId("Ab12Cd")]);
    expect(deleteWhere).toHaveBeenCalledOnce();
  });
});
