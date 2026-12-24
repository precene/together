import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";

export function createNotFoundHandler(): RequestHandler {
  return (request, response) => {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: `Route ${request.method} ${request.path} was not found`,
      },
    });
  };
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    logger.error(
      {
        err: error,
        method: request.method,
        path: request.path,
      },
      "Unhandled HTTP error",
    );

    response.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    });
  };
}
