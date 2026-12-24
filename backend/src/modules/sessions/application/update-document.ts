import type { SessionId } from "../domain/session-id.js";
import type { CollaborativeDocumentStore } from "./collaborative-document-store.js";

export interface UpdateDocumentHandler {
  execute(sessionId: SessionId, update: Uint8Array): Promise<void>;
}

export class UpdateDocument implements UpdateDocumentHandler {
  constructor(private readonly documentStore: CollaborativeDocumentStore) {}

  async execute(sessionId: SessionId, update: Uint8Array): Promise<void> {
    await this.documentStore.applyUpdate(sessionId, update);
  }
}
