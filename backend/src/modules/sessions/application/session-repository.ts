import type { Session } from "../domain/session.js";
import type { SessionId } from "../domain/session-id.js";

export interface SessionRepository {
  create(session: Session): Promise<void>;
  findById(id: SessionId): Promise<Session | null>;
  deleteExpired(now: Date): Promise<SessionId[]>;
}

export class SessionIdCollisionError extends Error {
  override readonly name = "SessionIdCollisionError";
}
