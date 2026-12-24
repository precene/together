import { z } from "zod";

import { sessionDetailsSchema } from "../http/sessions.js";
import { sessionIdSchema } from "../schemas/session.js";
import type {
  DocumentSyncPayload,
  DocumentSyncResult,
  DocumentUpdatePayload,
  DocumentUpdateResult,
} from "./documents.js";

export const joinSessionPayloadSchema = z.object({
  sessionId: sessionIdSchema,
  clientId: z.uuid(),
});

export type JoinSessionPayload = z.infer<typeof joinSessionPayloadSchema>;

export const joinSessionResultSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    session: sessionDetailsSchema,
    connectedUsers: z.number().int().nonnegative(),
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({
      code: z.enum([
        "INVALID_PAYLOAD",
        "SESSION_NOT_FOUND",
        "SESSION_EXPIRED",
        "RATE_LIMITED",
        "INTERNAL_SERVER_ERROR",
      ]),
      message: z.string(),
    }),
  }),
]);

export type JoinSessionResult = z.infer<typeof joinSessionResultSchema>;

export const connectedUsersPayloadSchema = z.object({
  sessionId: sessionIdSchema,
  count: z.number().int().nonnegative(),
});

export type ConnectedUsersPayload = z.infer<typeof connectedUsersPayloadSchema>;

export const sessionExpiredPayloadSchema = z.object({
  sessionId: sessionIdSchema,
  expiredAt: z.iso.datetime(),
});

export type SessionExpiredPayload = z.infer<typeof sessionExpiredPayloadSchema>;

export interface ClientToServerEvents {
  "session:join": (
    payload: JoinSessionPayload,
    acknowledge: (result: JoinSessionResult) => void,
  ) => void;
  "document:sync": (
    payload: DocumentSyncPayload,
    acknowledge: (result: DocumentSyncResult) => void,
  ) => void;
  "document:update": (
    payload: DocumentUpdatePayload,
    acknowledge: (result: DocumentUpdateResult) => void,
  ) => void;
}

export interface ServerToClientEvents {
  "session:connected-users": (payload: ConnectedUsersPayload) => void;
  "session:expired": (payload: SessionExpiredPayload) => void;
  "document:update": (payload: DocumentUpdatePayload) => void;
}

export type InterServerEvents = Record<string, never>;

export interface SocketData {
  sessionId?: string;
  clientId?: string;
  expiresAt?: string;
}
