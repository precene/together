import { randomUUID } from "node:crypto";

import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

import type { AppConfig } from "./config/env.js";
import {
  createErrorHandler,
  createNotFoundHandler,
} from "./infrastructure/http/error-handlers.js";
import {
  createHealthRouter,
  type ReadinessCheck,
} from "./infrastructure/http/health-router.js";
import type { CreateSessionHandler } from "./modules/sessions/application/create-session.js";
import { createSessionRouter } from "./modules/sessions/presentation/session-router.js";

export type AppDependencies = {
  createSession: CreateSessionHandler;
  readinessCheck: ReadinessCheck;
};

export function createApp(
  config: AppConfig,
  logger: Logger,
  dependencies: AppDependencies,
): Express {
  const app = express();

  app.disable("x-powered-by");
  if (config.trustProxy > 0) {
    app.set("trust proxy", config.trustProxy);
  }
  app.use(
    pinoHttp({
      logger,
      genReqId: (request, response) => {
        const incomingRequestId = request.headers["x-request-id"];
        const requestId =
          typeof incomingRequestId === "string"
            ? incomingRequestId
            : randomUUID();

        response.setHeader("x-request-id", requestId);
        return requestId;
      },
      autoLogging: {
        ignore: (request) => request.url.startsWith("/health/"),
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendOrigin,
      methods: ["GET", "POST"],
    }),
  );
  app.use(express.json({ limit: "16kb" }));

  app.use("/health", createHealthRouter(dependencies.readinessCheck));
  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.use("/api/sessions", createSessionRouter(dependencies.createSession));

  app.use(createNotFoundHandler());
  app.use(createErrorHandler(logger));

  return app;
}
