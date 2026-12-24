import type { Server as HttpServer } from "node:http";

import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "@code-share/contracts";
import type { Logger } from "pino";
import { Server as SocketServer } from "socket.io";

import type { AppConfig } from "../../config/env.js";
import type { AppSocketServer } from "./types.js";

export function createSocketServer(
  httpServer: HttpServer,
  config: AppConfig,
  logger: Logger,
): AppSocketServer {
  const socketServer = new SocketServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: config.frontendOrigin,
      methods: ["GET", "POST"],
    },
    maxHttpBufferSize: 1_100_000,
    serveClient: false,
  });

  socketServer.on("connection", (socket) => {
    const connectionLogger = logger.child({ socketId: socket.id });

    connectionLogger.info("Socket connected");

    socket.on("disconnect", (reason) => {
      connectionLogger.info({ reason }, "Socket disconnected");
    });

    socket.on("error", (error) => {
      connectionLogger.warn({ err: error }, "Socket error");
    });
  });

  socketServer.engine.on("connection_error", (error) => {
    logger.warn(
      {
        code: error.code,
        message: error.message,
      },
      "Socket connection error",
    );
  });

  return socketServer;
}
