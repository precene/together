import {
  createSessionResponseSchema,
  type CreateSessionResponse,
} from "@code-share/contracts";
import { Router } from "express";

import type { CreateSessionHandler } from "../application/create-session.js";

export function createSessionRouter(
  createSessionHandler: CreateSessionHandler,
): Router {
  const router = Router();

  router.post("/", async (_request, response) => {
    const session = await createSessionHandler.execute();
    const payload: CreateSessionResponse = {
      sessionId: session.id,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    };

    response.status(201).json(createSessionResponseSchema.parse(payload));
  });

  return router;
}
