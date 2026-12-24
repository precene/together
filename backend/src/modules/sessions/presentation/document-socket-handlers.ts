import {
  documentSyncPayloadSchema,
  documentSyncResultSchema,
  documentUpdatePayloadSchema,
  documentUpdateResultSchema,
  type DocumentSyncResult,
  type DocumentUpdateResult,
} from "@code-share/contracts";
import type { Logger } from "pino";

import {
  SocketEventRateLimiter,
  type SocketRateLimitOptions,
} from "../../../infrastructure/socket/rate-limiter.js";
import type { AppSocketServer } from "../../../infrastructure/socket/types.js";
import type { Clock } from "../application/create-session.js";
import {
  DocumentTooLargeError,
  InvalidDocumentUpdateError,
} from "../application/collaborative-document-store.js";
import type { SynchronizeDocumentHandler } from "../application/synchronize-document.js";
import type { UpdateDocumentHandler } from "../application/update-document.js";
import { toSessionId } from "../domain/session-id.js";
import { sessionRoomName } from "./session-room.js";

const DEFAULT_SYNC_RATE_LIMIT: SocketRateLimitOptions = {
  maxEvents: 30,
  windowMilliseconds: 60_000,
};

const DEFAULT_UPDATE_RATE_LIMIT: SocketRateLimitOptions = {
  maxEvents: 300,
  windowMilliseconds: 10_000,
};

export type DocumentSocketHandlerOptions = {
  syncRateLimit?: SocketRateLimitOptions;
  updateRateLimit?: SocketRateLimitOptions;
};

type DocumentErrorCode =
  | "NOT_JOINED"
  | "SESSION_EXPIRED"
  | "INVALID_PAYLOAD"
  | "INVALID_DOCUMENT_UPDATE"
  | "DOCUMENT_TOO_LARGE"
  | "RATE_LIMITED"
  | "INTERNAL_SERVER_ERROR";

function syncFailure(
  code: DocumentErrorCode,
  message: string,
): DocumentSyncResult {
  return documentSyncResultSchema.parse({
    ok: false,
    error: { code, message },
  });
}

function updateFailure(
  code: DocumentErrorCode,
  message: string,
): DocumentUpdateResult {
  return documentUpdateResultSchema.parse({
    ok: false,
    error: { code, message },
  });
}

function errorCode(error: unknown): DocumentErrorCode {
  if (error instanceof DocumentTooLargeError) {
    return "DOCUMENT_TOO_LARGE";
  }

  if (error instanceof InvalidDocumentUpdateError) {
    return "INVALID_DOCUMENT_UPDATE";
  }

  return "INTERNAL_SERVER_ERROR";
}

export function registerDocumentSocketHandlers(
  socketServer: AppSocketServer,
  synchronizeDocument: SynchronizeDocumentHandler,
  updateDocument: UpdateDocumentHandler,
  logger: Logger,
  clock: Clock = { now: () => new Date() },
  options: DocumentSocketHandlerOptions = {},
): void {
  const syncRateLimit = options.syncRateLimit ?? DEFAULT_SYNC_RATE_LIMIT;
  const updateRateLimit = options.updateRateLimit ?? DEFAULT_UPDATE_RATE_LIMIT;

  socketServer.on("connection", (socket) => {
    const syncLimiter = new SocketEventRateLimiter(syncRateLimit);
    const updateLimiter = new SocketEventRateLimiter(updateRateLimit);

    socket.on("document:sync", async (payload, acknowledge) => {
      if (typeof acknowledge !== "function") {
        return;
      }

      if (!syncLimiter.consume()) {
        acknowledge(
          syncFailure(
            "RATE_LIMITED",
            "Too many document sync requests. Please wait a moment and try again.",
          ),
        );
        return;
      }

      const sessionId = socket.data.sessionId;

      if (!sessionId) {
        acknowledge(syncFailure("NOT_JOINED", "Join a session before syncing"));
        return;
      }

      if (
        socket.data.expiresAt &&
        clock.now().getTime() >= new Date(socket.data.expiresAt).getTime()
      ) {
        acknowledge(syncFailure("SESSION_EXPIRED", "The session has expired"));
        return;
      }

      const parsedPayload = documentSyncPayloadSchema.safeParse(payload);

      if (!parsedPayload.success) {
        acknowledge(syncFailure("INVALID_PAYLOAD", "Invalid sync payload"));
        return;
      }

      try {
        const update = await synchronizeDocument.execute(
          toSessionId(sessionId),
          parsedPayload.data.stateVector,
        );
        acknowledge(documentSyncResultSchema.parse({ ok: true, update }));
      } catch (error) {
        const code = errorCode(error);

        if (code === "INTERNAL_SERVER_ERROR") {
          logger.error(
            { err: error, sessionId, socketId: socket.id },
            "Failed to synchronize document",
          );
        }

        acknowledge(
          syncFailure(code, "The document could not be synchronized"),
        );
      }
    });

    socket.on("document:update", async (payload, acknowledge) => {
      if (typeof acknowledge !== "function") {
        return;
      }

      if (!updateLimiter.consume()) {
        acknowledge(
          updateFailure(
            "RATE_LIMITED",
            "Too many document updates. Please slow down and try again.",
          ),
        );
        return;
      }

      const sessionId = socket.data.sessionId;

      if (!sessionId) {
        acknowledge(
          updateFailure("NOT_JOINED", "Join a session before editing"),
        );
        return;
      }

      if (
        socket.data.expiresAt &&
        clock.now().getTime() >= new Date(socket.data.expiresAt).getTime()
      ) {
        acknowledge(
          updateFailure("SESSION_EXPIRED", "The session has expired"),
        );
        return;
      }

      const parsedPayload = documentUpdatePayloadSchema.safeParse(payload);

      if (!parsedPayload.success) {
        acknowledge(
          updateFailure("INVALID_PAYLOAD", "Invalid document update"),
        );
        return;
      }

      try {
        await updateDocument.execute(
          toSessionId(sessionId),
          parsedPayload.data.update,
        );
        acknowledge(documentUpdateResultSchema.parse({ ok: true }));
        socket
          .to(sessionRoomName(sessionId))
          .emit("document:update", parsedPayload.data);
      } catch (error) {
        const code = errorCode(error);

        if (code === "INTERNAL_SERVER_ERROR") {
          logger.error(
            { err: error, sessionId, socketId: socket.id },
            "Failed to apply document update",
          );
        }

        acknowledge(updateFailure(code, "The document update was rejected"));
      }
    });
  });
}
