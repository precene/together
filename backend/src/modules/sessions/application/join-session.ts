import type { SessionId } from "../domain/session-id.js";
import { isSessionExpired, type Session } from "../domain/session.js";
import type { Clock } from "./create-session.js";
import type { SessionRepository } from "./session-repository.js";

export class SessionNotFoundError extends Error {
  override readonly name = "SessionNotFoundError";
}

export class SessionExpiredError extends Error {
  override readonly name = "SessionExpiredError";
}

export interface JoinSessionHandler {
  execute(id: SessionId): Promise<Session>;
}

export class JoinSession implements JoinSessionHandler {
  constructor(
    private readonly repository: SessionRepository,
    private readonly clock: Clock,
  ) {}

  async execute(id: SessionId): Promise<Session> {
    const session = await this.repository.findById(id);

    if (!session) {
      throw new SessionNotFoundError();
    }

    if (isSessionExpired(session, this.clock.now())) {
      throw new SessionExpiredError();
    }

    return session;
  }
}
