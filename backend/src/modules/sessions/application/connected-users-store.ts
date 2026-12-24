import type { SessionId } from "../domain/session-id.js";

export interface ConnectedUsersStore {
  connect(sessionId: SessionId, clientId: string, socketId: string): number;
  disconnect(sessionId: SessionId, clientId: string, socketId: string): number;
  count(sessionId: SessionId): number;
  clear(sessionId: SessionId): void;
}
