import {
  joinSessionPayloadSchema,
  joinSessionResultSchema,
  type JoinSessionResult,
} from "@code-share/contracts";
import type { Logger } from "pino";

import {
  SocketEventRateLimiter,
  type SocketRateLimitOptions,
} from "../../../infrastructure/socket/rate-limiter.js";
import type { AppSocketServer } from "../../../infrastructure/socket/types.js";
import type { ConnectedUsersStore } from "../application/connected-users-store.js";
import type { SessionExpirationScheduler } from "../application/session-expiration-scheduler.js";
import {
  SessionExpiredError,
  SessionNotFoundError,
  type JoinSessionHandler,
} from "../application/join-session.js";
import { toSessionId, type SessionId } from "../domain/session-id.js";
import type { Session } from "../domain/session.js";
import { sessionRoomName } from "./session-room.js";

const DEFAULT_JOIN_RATE_LIMIT: SocketRateLimitOptions = {
  maxEvents: 20,
  windowMilliseconds: 60_000,
};

export type SessionSocketHandlerOptions = {
  joinRateLimit?: SocketRateLimitOptions;
  onSessionEmpty?: (sessionId: SessionId) => Promise<void> | void;
};

function successResult(
  session: Session,
  connectedUsers: number,
): JoinSessionResult {
  return joinSessionResultSchema.parse({
    ok: true,
    session: {
      sessionId: session.id,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    },
    connectedUsers,
  });
}

function failureResult(
  code:
    | "INVALID_PAYLOAD"
    | "SESSION_NOT_FOUND"
    | "SESSION_EXPIRED"
    | "RATE_LIMITED"
    | "INTERNAL_SERVER_ERROR",
  message: string,
): JoinSessionResult {
  return joinSessionResultSchema.parse({
    ok: false,
    error: { code, message },
  });
}

export function registerSessionSocketHandlers(
  socketServer: AppSocketServer,
  joinSessionHandler: JoinSessionHandler,
  connectedUsersStore: ConnectedUsersStore,
  logger: Logger,
  expirationScheduler?: SessionExpirationScheduler,
  options: SessionSocketHandlerOptions = {},
): void {
  const joinRateLimit = options.joinRateLimit ?? DEFAULT_JOIN_RATE_LIMIT;

  const notifyIfSessionEmpty = (sessionId: SessionId, count: number): void => {
    if (count > 0 || !options.onSessionEmpty) {
      return;
    }

    void Promise.resolve(options.onSessionEmpty(sessionId)).catch(
      (error: unknown) => {
        logger.error(
          { err: error, sessionId },
          "Failed to clean up idle session",
        );
      },
    );
  };

  socketServer.on("connection", (socket) => {
    const joinLimiter = new SocketEventRateLimiter(joinRateLimit);
    const broadcastConnectedUsers = (
      sessionId: string,
      count: number,
    ): void => {
      socketServer
        .to(sessionRoomName(sessionId))
        .emit("session:connected-users", {
          sessionId,
          count,
        });
    };

    socket.on("session:join", async (payload, acknowledge) => {
      if (typeof acknowledge !== "function") {
        return;
      }

      if (!joinLimiter.consume()) {
        acknowledge(
          failureResult(
            "RATE_LIMITED",
            "Too many session join requests. Please wait a moment and try again.",
          ),
        );
        return;
      }

      const parsedPayload = joinSessionPayloadSchema.safeParse(payload);

      if (!parsedPayload.success) {
        acknowledge(
          failureResult("INVALID_PAYLOAD", "A valid session ID is required"),
        );
        return;
      }

      try {
        const session = await joinSessionHandler.execute(
          toSessionId(parsedPayload.data.sessionId),
        );

        if (!socket.connected) {
          return;
        }

        const previousSessionId = socket.data.sessionId;
        const previousClientId = socket.data.clientId;

        if (
          previousSessionId &&
          previousClientId &&
          (previousSessionId !== session.id ||
            previousClientId !== parsedPayload.data.clientId)
        ) {
          await socket.leave(sessionRoomName(previousSessionId));
          const previousTypedId = toSessionId(previousSessionId);
          const previousCount = connectedUsersStore.disconnect(
            previousTypedId,
            previousClientId,
            socket.id,
          );
          broadcastConnectedUsers(previousSessionId, previousCount);
          notifyIfSessionEmpty(previousTypedId, previousCount);
        }

        if (!socket.connected) {
          return;
        }

        await socket.join(sessionRoomName(session.id));

        if (!socket.connected) {
          await socket.leave(sessionRoomName(session.id));
          return;
        }

        socket.data.sessionId = session.id;
        socket.data.clientId = parsedPayload.data.clientId;
        socket.data.expiresAt = session.expiresAt.toISOString();
        const connectedUsers = connectedUsersStore.connect(
          session.id,
          parsedPayload.data.clientId,
          socket.id,
        );

        acknowledge(successResult(session, connectedUsers));
        broadcastConnectedUsers(session.id, connectedUsers);
        expirationScheduler?.schedule(session.id, session.expiresAt);
      } catch (error) {
        if (error instanceof SessionNotFoundError) {
          acknowledge(
            failureResult("SESSION_NOT_FOUND", "The session does not exist"),
          );
          return;
        }

        if (error instanceof SessionExpiredError) {
          acknowledge(
            failureResult("SESSION_EXPIRED", "The session has expired"),
          );
          return;
        }

        logger.error(
          {
            err: error,
            sessionId: parsedPayload.data.sessionId,
            socketId: socket.id,
          },
          "Failed to join session",
        );
        acknowledge(
          failureResult(
            "INTERNAL_SERVER_ERROR",
            "The session could not be joined",
          ),
        );
      }
    });

    socket.on("disconnect", () => {
      const sessionId = socket.data.sessionId;
      const clientId = socket.data.clientId;

      if (!sessionId || !clientId) {
        return;
      }

      const typedSessionId = toSessionId(sessionId);
      const connectedUsers = connectedUsersStore.disconnect(
        typedSessionId,
        clientId,
        socket.id,
      );
      broadcastConnectedUsers(sessionId, connectedUsers);
      notifyIfSessionEmpty(typedSessionId, connectedUsers);
    });
  });
}
