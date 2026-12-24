import type { SessionId } from "../domain/session-id.js";

export interface CollaborativeDocumentStore {
  encodeState(
    sessionId: SessionId,
    stateVector?: Uint8Array,
  ): Promise<Uint8Array>;
  applyUpdate(sessionId: SessionId, update: Uint8Array): Promise<void>;
  discard(sessionId: SessionId): Promise<void>;
  evict?(sessionId: SessionId): Promise<void>;
  flushAll(): Promise<void>;
}

export class InvalidDocumentUpdateError extends Error {
  override readonly name = "InvalidDocumentUpdateError";
}

export class DocumentTooLargeError extends Error {
  override readonly name = "DocumentTooLargeError";
}
