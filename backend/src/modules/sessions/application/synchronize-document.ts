import type { SessionId } from "../domain/session-id.js";
import type { CollaborativeDocumentStore } from "./collaborative-document-store.js";

export interface SynchronizeDocumentHandler {
  execute(sessionId: SessionId, stateVector?: Uint8Array): Promise<Uint8Array>;
}

export class SynchronizeDocument implements SynchronizeDocumentHandler {
  constructor(private readonly documentStore: CollaborativeDocumentStore) {}

  execute(sessionId: SessionId, stateVector?: Uint8Array): Promise<Uint8Array> {
    return this.documentStore.encodeState(sessionId, stateVector);
  }
}
