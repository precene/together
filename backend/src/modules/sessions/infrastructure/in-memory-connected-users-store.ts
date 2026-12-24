import type { ConnectedUsersStore } from "../application/connected-users-store.js";
import type { SessionId } from "../domain/session-id.js";

type ClientSockets = Map<string, Set<string>>;

export class InMemoryConnectedUsersStore implements ConnectedUsersStore {
  private readonly sessions = new Map<SessionId, ClientSockets>();

  connect(sessionId: SessionId, clientId: string, socketId: string): number {
    let clients = this.sessions.get(sessionId);

    if (!clients) {
      clients = new Map();
      this.sessions.set(sessionId, clients);
    }

    let sockets = clients.get(clientId);

    if (!sockets) {
      sockets = new Set();
      clients.set(clientId, sockets);
    }

    sockets.add(socketId);
    return clients.size;
  }

  disconnect(sessionId: SessionId, clientId: string, socketId: string): number {
    const clients = this.sessions.get(sessionId);

    if (!clients) {
      return 0;
    }

    const sockets = clients.get(clientId);

    if (sockets) {
      sockets.delete(socketId);

      if (sockets.size === 0) {
        clients.delete(clientId);
      }
    }

    if (clients.size === 0) {
      this.sessions.delete(sessionId);
      return 0;
    }

    return clients.size;
  }

  count(sessionId: SessionId): number {
    return this.sessions.get(sessionId)?.size ?? 0;
  }

  clear(sessionId: SessionId): void {
    this.sessions.delete(sessionId);
  }
}
