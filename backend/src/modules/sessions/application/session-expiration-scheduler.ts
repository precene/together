import type { SessionId } from "../domain/session-id.js";

export interface SessionExpirationScheduler {
  schedule(sessionId: SessionId, expiresAt: Date): void;
  stop(): void;
}
