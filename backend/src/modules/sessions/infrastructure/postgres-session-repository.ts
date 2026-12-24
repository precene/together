import { eq, lte } from "drizzle-orm";

import type { Database } from "../../../infrastructure/database/database.js";
import { sessions } from "../../../infrastructure/database/schema.js";
import {
  SessionIdCollisionError,
  type SessionRepository,
} from "../application/session-repository.js";
import type { Session } from "../domain/session.js";
import { toSessionId, type SessionId } from "../domain/session-id.js";

const UNIQUE_VIOLATION_CODE = "23505";

function getDatabaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }

  if ("cause" in error) {
    return getDatabaseErrorCode(error.cause);
  }

  return undefined;
}

export class PostgresSessionRepository implements SessionRepository {
  constructor(private readonly database: Database) {}

  async create(session: Session): Promise<void> {
    try {
      await this.database.insert(sessions).values({
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      if (getDatabaseErrorCode(error) === UNIQUE_VIOLATION_CODE) {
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
    const deletedRows = await this.database
      .delete(sessions)
      .where(lte(sessions.expiresAt, now))
      .returning({ id: sessions.id });

    return deletedRows.map((row) => toSessionId(row.id));
  }
}
