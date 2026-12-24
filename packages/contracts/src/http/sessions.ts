import { z } from "zod";

import { sessionIdSchema } from "../schemas/session.js";

export const sessionDetailsSchema = z.object({
  sessionId: sessionIdSchema,
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

export const createSessionResponseSchema = sessionDetailsSchema;

export type SessionDetails = z.infer<typeof sessionDetailsSchema>;
export type CreateSessionResponse = z.infer<typeof createSessionResponseSchema>;
