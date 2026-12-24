import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type {
  ClientToServerEvents,
  DocumentUpdateResult,
  JoinSessionResult,
  ServerToClientEvents,
  SessionExpiredPayload,
} from "@code-share/contracts";
import pino from "pino";
import { io as createSocketClient, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import type { AppConfig } from "../../src/config/env.js";
import { createSocketServer } from "../../src/infrastructure/socket/socket-server.js";
import type { AppSocketServer } from "../../src/infrastructure/socket/types.js";
import { JoinSession } from "../../src/modules/sessions/application/join-session.js";
import type { SessionRepository } from "../../src/modules/sessions/application/session-repository.js";
import { SynchronizeDocument } from "../../src/modules/sessions/application/synchronize-document.js";
import { UpdateDocument } from "../../src/modules/sessions/application/update-document.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import type { Session } from "../../src/modules/sessions/domain/session.js";
import { InMemoryConnectedUsersStore } from "../../src/modules/sessions/infrastructure/in-memory-connected-users-store.js";
import { InMemorySessionExpirationScheduler } from "../../src/modules/sessions/infrastructure/in-memory-session-expiration-scheduler.js";
import {
  DOCUMENT_TEXT_KEY,
  InMemoryYjsDocumentStore,
} from "../../src/modules/sessions/infrastructure/in-memory-yjs-document-store.js";
import { registerDocumentSocketHandlers } from "../../src/modules/sessions/presentation/document-socket-handlers.js";
import { expireActiveSession } from "../../src/modules/sessions/presentation/expire-active-session.js";
import { registerSessionSocketHandlers } from "../../src/modules/sessions/presentation/session-socket-handlers.js";

type TestClient = Socket<ServerToClientEvents, ClientToServerEvents>;

const config: AppConfig = {
  nodeEnv: "test",
  host: "127.0.0.1",
  port: 4_000,
  frontendOrigin: "http://localhost:3000",
  databaseUrl: "postgresql://postgres:postgres@localhost:5432/code_share_test",
  sessionCleanupIntervalMilliseconds: 60_000,
  trustProxy: 0,
  logLevel: "silent",
};

function withAcknowledgement<T>(
  emit: (acknowledge: (result: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Socket acknowledgement timed out")),
      1_000,
    );

    emit((result) => {
      clearTimeout(timeout);
      resolve(result);
    });
  });
}

describe("active session expiration", () => {
  let socketServer: AppSocketServer;
  let client: TestClient;
  let scheduler: InMemorySessionExpirationScheduler;
  const connectedUsersStore = new InMemoryConnectedUsersStore();

  beforeAll(async () => {
    const session: Session = {
      id: toSessionId("5QEZBq"),
      createdAt: new Date(Date.now() - 1_000),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
    };
    const repository: SessionRepository = {
      create: vi.fn(),
      findById: vi.fn().mockResolvedValue(session),
      deleteExpired: vi.fn(),
    };
    const documentStore = new InMemoryYjsDocumentStore();
    const logger = pino({ level: "silent" });
    const httpServer = createServer();

    socketServer = createSocketServer(httpServer, config, logger);
    scheduler = new InMemorySessionExpirationScheduler((sessionId, expiredAt) =>
      expireActiveSession(
        socketServer,
        connectedUsersStore,
        documentStore,
        sessionId,
        expiredAt,
      ),
    );
    registerSessionSocketHandlers(
      socketServer,
      new JoinSession(repository, { now: () => new Date() }),
      connectedUsersStore,
      logger,
      scheduler,
    );
    registerDocumentSocketHandlers(
      socketServer,
      new SynchronizeDocument(documentStore),
      new UpdateDocument(documentStore),
      logger,
    );

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });
    const address = httpServer.address() as AddressInfo;
    client = createSocketClient(`http://127.0.0.1:${address.port}`, {
      transports: ["websocket"],
    });
    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
    });
  });

  afterAll(async () => {
    scheduler.stop();
    client.disconnect();
    await socketServer.close();
  });

  it("notifies the client, revokes access, and clears presence", async () => {
    const expirationEvent = new Promise<SessionExpiredPayload>(
      (resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Expiration event timed out")),
          1_000,
        );

        client.once("session:expired", (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        });
      },
    );
    const joinResult = await withAcknowledgement<JoinSessionResult>(
      (acknowledge) => {
        client.emit(
          "session:join",
          {
            sessionId: "5QEZBq",
            clientId: "00000000-0000-4000-8000-000000000001",
          },
          acknowledge,
        );
      },
    );

    expect(joinResult.ok).toBe(true);
    scheduler.schedule(toSessionId("5QEZBq"), new Date(Date.now() + 50));
    await expect(expirationEvent).resolves.toMatchObject({
      sessionId: "5QEZBq",
    });
    expect(connectedUsersStore.count(toSessionId("5QEZBq"))).toBe(0);

    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "too late");
    const updateResult = await withAcknowledgement<DocumentUpdateResult>(
      (acknowledge) => {
        client.emit(
          "document:update",
          { update: Y.encodeStateAsUpdate(source) },
          acknowledge,
        );
      },
    );

    expect(updateResult).toMatchObject({
      ok: false,
      error: { code: "NOT_JOINED" },
    });
  });
});
