import { sessionExpiredPayloadSchema } from "@code-share/contracts";

import type { AppSocketServer } from "../../../infrastructure/socket/types.js";
import type { CollaborativeDocumentStore } from "../application/collaborative-document-store.js";
import type { ConnectedUsersStore } from "../application/connected-users-store.js";
import type { SessionId } from "../domain/session-id.js";
import { sessionRoomName } from "./session-room.js";

export async function expireActiveSession(
  socketServer: AppSocketServer,
  connectedUsersStore: ConnectedUsersStore,
  documentStore: CollaborativeDocumentStore,
  sessionId: SessionId,
  expiredAt: Date,
): Promise<void> {
  const room = sessionRoomName(sessionId);
  const payload = sessionExpiredPayloadSchema.parse({
    sessionId,
    expiredAt: expiredAt.toISOString(),
  });

  socketServer.to(room).emit("session:expired", payload);

  for (const socket of socketServer.sockets.sockets.values()) {
    if (socket.data.sessionId !== sessionId) {
      continue;
    }

    delete socket.data.sessionId;
    delete socket.data.clientId;
    delete socket.data.expiresAt;
    await socket.leave(room);
  }

  connectedUsersStore.clear(sessionId);
  await documentStore.discard(sessionId);
}
