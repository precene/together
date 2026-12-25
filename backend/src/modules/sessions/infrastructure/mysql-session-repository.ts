import { eq, inArray, lte } from "drizzle-orm";

import type { Database } from "../../../infrastructure/database/database.js";
import { sessions } from "../../../infrastructure/database/schema.js";
import {
  SessionIdCollisionError,
  type SessionRepository,
} from "../application/session-repository.js";
import type { Session } from "../domain/session.js";
import { toSessionId, type SessionId } from "../domain/session-id.js";

const DUPLICATE_ENTRY_CODE = "ER_DUP_ENTRY";
const DUPLICATE_ENTRY_ERRNO = 1062;

function isDuplicateEntryError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("code" in error && error.code === DUPLICATE_ENTRY_CODE) {
    return true;
  }

  if ("errno" in error && error.errno === DUPLICATE_ENTRY_ERRNO) {
    return true;
  }

  if ("cause" in error) {
    return isDuplicateEntryError(error.cause);
  }

  return false;
}

export class MysqlSessionRepository implements SessionRepository {
  constructor(private readonly database: Database) {}

  async create(session: Session): Promise<void> {
    try {
      await this.database.insert(sessions).values({
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      if (isDuplicateEntryError(error)) {
        throw new SessionIdCollisionError();
      }

      throw error;
    }
  }

  async findById(id: SessionId): Promise<Session | null> {
    const [row] = await this.database
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .limit(1);

    if (!row) {
      return null;
    }

    return {
      id: toSessionId(row.id),
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    };
  }

  async deleteExpired(now: Date): Promise<SessionId[]> {
    return this.database.transaction(async (transaction) => {
      const expiredRows = await transaction
        .select({ id: sessions.id })
        .from(sessions)
        .where(lte(sessions.expiresAt, now));

      if (expiredRows.length === 0) {
        return [];
      }

      const expiredIds = expiredRows.map((row) => row.id);
      await transaction
        .delete(sessions)
        .where(inArray(sessions.id, expiredIds));

      return expiredIds.map((id) => toSessionId(id));
    });
  }
}
