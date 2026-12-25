import { createServer } from "node:http";

import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createDatabaseConnection } from "./infrastructure/database/database.js";
import { createDatabaseReadinessCheck } from "./infrastructure/database/readiness.js";
import { createLogger } from "./infrastructure/logging/logger.js";
import { createSocketServer } from "./infrastructure/socket/socket-server.js";
import { ExpiredSessionsJob } from "./jobs/expire-sessions.js";
import { CreateSession } from "./modules/sessions/application/create-session.js";
import { ExpireSessions } from "./modules/sessions/application/expire-sessions.js";
import { JoinSession } from "./modules/sessions/application/join-session.js";
import { SynchronizeDocument } from "./modules/sessions/application/synchronize-document.js";
import { UpdateDocument } from "./modules/sessions/application/update-document.js";
import type { SessionId } from "./modules/sessions/domain/session-id.js";
import { CryptoSessionIdGenerator } from "./modules/sessions/infrastructure/crypto-session-id-generator.js";
import { InMemoryConnectedUsersStore } from "./modules/sessions/infrastructure/in-memory-connected-users-store.js";
import { InMemorySessionExpirationScheduler } from "./modules/sessions/infrastructure/in-memory-session-expiration-scheduler.js";
import { PersistentYjsDocumentStore } from "./modules/sessions/infrastructure/persistent-yjs-document-store.js";
import { MysqlDocumentSnapshotRepository } from "./modules/sessions/infrastructure/mysql-document-snapshot-repository.js";
import { MysqlSessionRepository } from "./modules/sessions/infrastructure/mysql-session-repository.js";
import { registerDocumentSocketHandlers } from "./modules/sessions/presentation/document-socket-handlers.js";
import { expireActiveSession } from "./modules/sessions/presentation/expire-active-session.js";
import { registerSessionSocketHandlers } from "./modules/sessions/presentation/session-socket-handlers.js";

const config = loadConfig();
const logger = createLogger(config);
const { database, pool } = createDatabaseConnection(config.databaseUrl);
pool.pool.on("error", (error: unknown) => {
  logger.error({ err: error }, "Unexpected database pool error");
});
const sessionRepository = new MysqlSessionRepository(database);
const createSession = new CreateSession(
  sessionRepository,
  new CryptoSessionIdGenerator(),
  { now: () => new Date() },
);
const joinSession = new JoinSession(sessionRepository, {
  now: () => new Date(),
});
const connectedUsersStore = new InMemoryConnectedUsersStore();
const documentStore = new PersistentYjsDocumentStore(
  new MysqlDocumentSnapshotRepository(database),
  {
    onPersistenceError: (error, sessionId) => {
      logger.error(
        { err: error, sessionId },
        "Failed to persist collaborative document",
      );
    },
  },
);
const synchronizeDocument = new SynchronizeDocument(documentStore);
const updateDocument = new UpdateDocument(documentStore);
const app = createApp(config, logger, {
  createSession,
  readinessCheck: createDatabaseReadinessCheck(pool),
});
const httpServer = createServer(app);
const socketServer = createSocketServer(httpServer, config, logger);
const expireActiveSessionState = (sessionId: SessionId, expiredAt: Date) =>
  expireActiveSession(
    socketServer,
    connectedUsersStore,
    documentStore,
    sessionId,
    expiredAt,
  );
const expirationScheduler = new InMemorySessionExpirationScheduler(
  expireActiveSessionState,
  Date.now,
  (error, sessionId) => {
    logger.error({ err: error, sessionId }, "Active-session expiration failed");
  },
);
registerSessionSocketHandlers(
  socketServer,
  joinSession,
  connectedUsersStore,
  logger,
  expirationScheduler,
  {
    onSessionEmpty: (sessionId) => documentStore.evict(sessionId),
  },
);
registerDocumentSocketHandlers(
  socketServer,
  synchronizeDocument,
  updateDocument,
  logger,
);
const expiredSessionsJob = new ExpiredSessionsJob(
  new ExpireSessions(sessionRepository, { now: () => new Date() }),
  expireActiveSessionState,
  logger,
  config.sessionCleanupIntervalMilliseconds,
);

let isShuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, "Graceful shutdown started");
  expiredSessionsJob.stop();
  expirationScheduler.stop();

  try {
    await socketServer.close();
    await documentStore.flushAll();
    logger.info("Graceful shutdown completed");
  } catch (error) {
    logger.error({ err: error }, "Server failed to close cleanly");
    process.exitCode = 1;
  } finally {
    try {
      await pool.end();
    } catch (error) {
      logger.error({ err: error }, "Failed to close database pool");
      process.exitCode = 1;
    }
  }
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

httpServer.on("error", (error) => {
  logger.fatal({ err: error }, "HTTP server error");
  process.exitCode = 1;
});

const onListening = () => {
  expiredSessionsJob.start();
  logger.info(
    {
      host: config.host ?? "::",
      port: config.port,
      frontendOrigin: config.frontendOrigin,
    },
    "Backend is listening",
  );
};

if (config.host) {
  httpServer.listen(config.port, config.host, onListening);
} else {
  httpServer.listen(config.port, onListening);
}
