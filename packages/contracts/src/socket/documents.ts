import { z } from "zod";

export const MAX_DOCUMENT_UPDATE_BYTES = 1_048_576;

const binaryUpdateSchema = z
  .instanceof(Uint8Array)
  .refine(
    (value) => value.byteLength <= MAX_DOCUMENT_UPDATE_BYTES,
    "Document update exceeds the maximum size",
  );

export const documentSyncPayloadSchema = z.object({
  stateVector: binaryUpdateSchema.optional(),
});

export type DocumentSyncPayload = z.infer<typeof documentSyncPayloadSchema>;

export const documentUpdatePayloadSchema = z.object({
  update: binaryUpdateSchema,
});

export type DocumentUpdatePayload = z.infer<typeof documentUpdatePayloadSchema>;

const documentErrorSchema = z.object({
  code: z.enum([
    "NOT_JOINED",
    "SESSION_EXPIRED",
    "INVALID_PAYLOAD",
    "INVALID_DOCUMENT_UPDATE",
    "DOCUMENT_TOO_LARGE",
    "RATE_LIMITED",
    "INTERNAL_SERVER_ERROR",
  ]),
  message: z.string(),
});

export const documentSyncResultSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    update: binaryUpdateSchema,
  }),
  z.object({
    ok: z.literal(false),
    error: documentErrorSchema,
  }),
]);

export type DocumentSyncResult = z.infer<typeof documentSyncResultSchema>;

export const documentUpdateResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    error: documentErrorSchema,
  }),
]);

export type DocumentUpdateResult = z.infer<typeof documentUpdateResultSchema>;
