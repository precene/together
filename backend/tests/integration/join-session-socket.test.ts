import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import type {
  ClientToServerEvents,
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

import type { AppConfig } from "../../src/config/env.js";
import { createSocketServer } from "../../src/infrastructure/socket/socket-server.js";
import type { AppSocketServer } from "../../src/infrastructure/socket/types.js";
import { JoinSession } from "../../src/modules/sessions/application/join-session.js";
import type { SessionRepository } from "../../src/modules/sessions/application/session-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { createSession } from "../../src/modules/sessions/domain/session.js";
import { InMemoryConnectedUsersStore } from "../../src/modules/sessions/infrastructure/in-memory-connected-users-store.js";
import { registerSessionSocketHandlers } from "../../src/modules/sessions/presentation/session-socket-handlers.js";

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

const CLIENT_ID = "00000000-0000-4000-8000-000000000001";
const SECOND_CLIENT_ID = "00000000-0000-4000-8000-000000000002";

function emitJoin(
  socket: ClientSocket<ServerToClientEvents, ClientToServerEvents>,
  payload: JoinSessionPayload,
): Promise<JoinSessionResult> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Join acknowledgement timed out")),
      1_000,
    );

    socket.emit("session:join", payload, (result) => {
      clearTimeout(timeout);
      resolve(result);
    });
  });
}

describe("session:join", () => {
  let httpServer: HttpServer;
  let socketServer: AppSocketServer;
  let client: ClientSocket<ServerToClientEvents, ClientToServerEvents>;
  let serverUrl: string;

  beforeAll(async () => {
    const now = new Date("2026-10-02T12:00:00.000Z");
    const activeSession = createSession(toSessionId("5QEZBq"), now);
    const expiredSession = createSession(
      toSessionId("EXPRD1"),
      new Date("2026-10-01T12:00:00.000Z"),
    );
    const repository: SessionRepository = {
      create: vi.fn(),
      deleteExpired: vi.fn(),
      findById: vi.fn(async (id) => {
        if (id === activeSession.id) return activeSession;
        if (id === expiredSession.id) return expiredSession;
        return null;
      }),
    };
    const joinSession = new JoinSession(repository, { now: () => now });
    const logger = pino({ level: "silent" });

    httpServer = createServer();
    socketServer = createSocketServer(httpServer, config, logger);
    registerSessionSocketHandlers(
      socketServer,
      joinSession,
      new InMemoryConnectedUsersStore(),
      logger,
    );

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", resolve);
    });

    const address = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${address.port}`;
    client = createSocketClient(serverUrl, {
      transports: ["websocket"],
    });

    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
    });
  });

  afterAll(async () => {
    client.disconnect();
    await socketServer.close();
  });

  it("rejects an invalid session ID", async () => {
    const result = await emitJoin(client, {
      sessionId: "bad",
      clientId: CLIENT_ID,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: "A valid session ID is required",
      },
    });
  });

  it("rejects a session that does not exist", async () => {
    const result = await emitJoin(client, {
      sessionId: "MISS00",
      clientId: CLIENT_ID,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "SESSION_NOT_FOUND",
        message: "The session does not exist",
      },
    });
  });

  it("rejects an expired session", async () => {
    const result = await emitJoin(client, {
      sessionId: "EXPRD1",
      clientId: CLIENT_ID,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "SESSION_EXPIRED",
        message: "The session has expired",
      },
    });
  });

  it("joins an active session and returns authoritative metadata", async () => {
    const result = await emitJoin(client, {
      sessionId: "5QEZBq",
      clientId: CLIENT_ID,
    });

    expect(result).toEqual({
      ok: true,
      session: {
        sessionId: "5QEZBq",
        createdAt: "2026-10-02T12:00:00.000Z",
        expiresAt: "2026-10-03T12:00:00.000Z",
      },
      connectedUsers: 1,
    });
    expect(socketServer.sockets.adapter.rooms.has("session:5QEZBq")).toBe(true);
  });

  it("counts browser identities instead of individual sockets", async () => {
    await emitJoin(client, {
      sessionId: "5QEZBq",
      clientId: CLIENT_ID,
    });

    const duplicateBrowser = createSocketClient(serverUrl, {
      transports: ["websocket"],
    });
    const otherBrowser = createSocketClient(serverUrl, {
      transports: ["websocket"],
    });

    try {
      await Promise.all([
        new Promise<void>((resolve, reject) => {
          duplicateBrowser.once("connect", resolve);
          duplicateBrowser.once("connect_error", reject);
        }),
        new Promise<void>((resolve, reject) => {
          otherBrowser.once("connect", resolve);
          otherBrowser.once("connect_error", reject);
        }),
      ]);

      const duplicateResult = await emitJoin(duplicateBrowser, {
        sessionId: "5QEZBq",
        clientId: CLIENT_ID,
      });
      expect(duplicateResult).toMatchObject({
        ok: true,
        connectedUsers: 1,
      });

      const twoUsersEvent = new Promise<void>((resolve) => {
        client.on("session:connected-users", function handler(payload) {
          if (payload.sessionId === "5QEZBq" && payload.count === 2) {
            client.off("session:connected-users", handler);
            resolve();
          }
        });
      });
      const otherResult = await emitJoin(otherBrowser, {
        sessionId: "5QEZBq",
        clientId: SECOND_CLIENT_ID,
      });

      expect(otherResult).toMatchObject({
        ok: true,
        connectedUsers: 2,
      });
      await twoUsersEvent;

      const oneUserEvent = new Promise<void>((resolve) => {
        client.on("session:connected-users", function handler(payload) {
          if (payload.sessionId === "5QEZBq" && payload.count === 1) {
            client.off("session:connected-users", handler);
            resolve();
          }
        });
      });

      otherBrowser.disconnect();
      await oneUserEvent;
    } finally {
      duplicateBrowser.disconnect();
      otherBrowser.disconnect();
    }
  });
});
