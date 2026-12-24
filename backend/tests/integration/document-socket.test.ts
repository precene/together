import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import type {
  ClientToServerEvents,
  DocumentSyncPayload,
  DocumentSyncResult,
  DocumentUpdatePayload,
  DocumentUpdateResult,
  JoinSessionPayload,
  JoinSessionResult,
  ServerToClientEvents,
} from "@code-share/contracts";
import pino from "pino";
import {
  io as createSocketClient,
  type Socket as ClientSocket,
} from "socket.io-client";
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
import { createSession } from "../../src/modules/sessions/domain/session.js";
import { InMemoryConnectedUsersStore } from "../../src/modules/sessions/infrastructure/in-memory-connected-users-store.js";
import {
  DOCUMENT_TEXT_KEY,
  InMemoryYjsDocumentStore,
} from "../../src/modules/sessions/infrastructure/in-memory-yjs-document-store.js";
import { registerDocumentSocketHandlers } from "../../src/modules/sessions/presentation/document-socket-handlers.js";
import { registerSessionSocketHandlers } from "../../src/modules/sessions/presentation/session-socket-handlers.js";

type TestClient = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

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

function join(client: TestClient, payload: JoinSessionPayload) {
  return withAcknowledgement<JoinSessionResult>((acknowledge) => {
    client.emit("session:join", payload, acknowledge);
  });
}

function sync(client: TestClient, payload: DocumentSyncPayload) {
  return withAcknowledgement<DocumentSyncResult>((acknowledge) => {
    client.emit("document:sync", payload, acknowledge);
  });
}

function update(client: TestClient, payload: DocumentUpdatePayload) {
  return withAcknowledgement<DocumentUpdateResult>((acknowledge) => {
    client.emit("document:update", payload, acknowledge);
  });
}

function connectClient(url: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const client: TestClient = createSocketClient(url, {
      transports: ["websocket"],
    });

    client.once("connect", () => resolve(client));
    client.once("connect_error", reject);
  });
}

describe("collaborative document socket events", () => {
  let httpServer: HttpServer;
  let socketServer: AppSocketServer;
  let firstClient: TestClient;
  let secondClient: TestClient;
  let serverUrl: string;

  beforeAll(async () => {
    const now = new Date("2026-10-02T12:00:00.000Z");
    const session = createSession(toSessionId("5QEZBq"), now);
    const repository: SessionRepository = {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findById: vi.fn().mockResolvedValue(session),
    };
    const logger = pino({ level: "silent" });
    const documentStore = new InMemoryYjsDocumentStore();

    httpServer = createServer();
    socketServer = createSocketServer(httpServer, config, logger);
    registerSessionSocketHandlers(
      socketServer,
      new JoinSession(repository, { now: () => now }),
      new InMemoryConnectedUsersStore(),
      logger,
    );
    registerDocumentSocketHandlers(
      socketServer,
      new SynchronizeDocument(documentStore),
      new UpdateDocument(documentStore),
      logger,
      { now: () => now },
    );

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });

    const address = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${address.port}`;
    [firstClient, secondClient] = await Promise.all([
      connectClient(serverUrl),
      connectClient(serverUrl),
    ]);

    await Promise.all([
      join(firstClient, {
        sessionId: "5QEZBq",
        clientId: "00000000-0000-4000-8000-000000000001",
      }),
      join(secondClient, {
        sessionId: "5QEZBq",
        clientId: "00000000-0000-4000-8000-000000000002",
      }),
    ]);
  });

  afterAll(async () => {
    firstClient.disconnect();
    secondClient.disconnect();
    await socketServer.close();
  });

  it("rejects document events before a socket joins a session", async () => {
    const unjoinedClient = await connectClient(serverUrl);
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "unauthorized");

    try {
      const result = await update(unjoinedClient, {
        update: Y.encodeStateAsUpdate(source),
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: "NOT_JOINED",
          message: "Join a session before editing",
        },
      });
    } finally {
      unjoinedClient.disconnect();
    }
  });

  it("synchronizes and broadcasts accepted Yjs updates", async () => {
    const firstDocument = new Y.Doc();
    const firstText = firstDocument.getText(DOCUMENT_TEXT_KEY);
    firstText.insert(0, "hello");

    await expect(
      update(firstClient, { update: Y.encodeStateAsUpdate(firstDocument) }),
    ).resolves.toEqual({ ok: true });

    const secondDocument = new Y.Doc();
    const initialSync = await sync(secondClient, {});
    expect(initialSync.ok).toBe(true);

    if (!initialSync.ok) {
      throw new Error("Expected document synchronization to succeed");
    }

    Y.applyUpdate(secondDocument, initialSync.update);
    expect(secondDocument.getText(DOCUMENT_TEXT_KEY).toString()).toBe("hello");

    const secondStateVector = Y.encodeStateVector(secondDocument);
    secondDocument
      .getText(DOCUMENT_TEXT_KEY)
      .insert(secondDocument.getText(DOCUMENT_TEXT_KEY).length, " world");
    const secondUpdate = Y.encodeStateAsUpdate(
      secondDocument,
      secondStateVector,
    );
    const broadcastReceived = new Promise<void>((resolve) => {
      firstClient.once("document:update", ({ update: receivedUpdate }) => {
        Y.applyUpdate(firstDocument, receivedUpdate);
        resolve();
      });
    });

    await expect(
      update(secondClient, { update: secondUpdate }),
    ).resolves.toEqual({ ok: true });
    await broadcastReceived;

    expect(firstText.toString()).toBe("hello world");
    expect(secondDocument.getText(DOCUMENT_TEXT_KEY).toString()).toBe(
      "hello world",
    );

    const differentialSync = await sync(firstClient, {
      stateVector: Y.encodeStateVector(firstDocument),
    });
    expect(differentialSync.ok).toBe(true);

    if (differentialSync.ok) {
      Y.applyUpdate(firstDocument, differentialSync.update);
      expect(firstText.toString()).toBe("hello world");
    }
  });

  it("rejects malformed Yjs updates", async () => {
    const result = await update(firstClient, {
      update: new Uint8Array([255]),
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "INVALID_DOCUMENT_UPDATE",
        message: "The document update was rejected",
      },
    });
  });
});
