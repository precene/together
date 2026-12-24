import type { SessionId } from "../domain/session-id.js";
import type { Clock } from "./create-session.js";
import type { SessionRepository } from "./session-repository.js";

export interface ExpireSessionsHandler {
  execute(): Promise<SessionId[]>;
}

export class ExpireSessions implements ExpireSessionsHandler {
  constructor(
    private readonly repository: SessionRepository,
    private readonly clock: Clock,
  ) {}

  execute(): Promise<SessionId[]> {
    return this.repository.deleteExpired(this.clock.now());
  }
}
