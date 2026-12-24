import * as Y from "yjs";

import {
  DocumentTooLargeError,
  InvalidDocumentUpdateError,
  type CollaborativeDocumentStore,
} from "../application/collaborative-document-store.js";
import type { SessionId } from "../domain/session-id.js";

export const DOCUMENT_TEXT_KEY = "content";
export const MAX_DOCUMENT_CHARACTERS = 1_000_000;

export class InMemoryYjsDocumentStore implements CollaborativeDocumentStore {
  private readonly documents = new Map<SessionId, Y.Doc>();

  constructor(
    private readonly maxDocumentCharacters = MAX_DOCUMENT_CHARACTERS,
  ) {}

  async encodeState(
    sessionId: SessionId,
    stateVector?: Uint8Array,
  ): Promise<Uint8Array> {
    const document = this.getOrCreate(sessionId);

    try {
      return stateVector
        ? Y.encodeStateAsUpdate(document, stateVector)
        : Y.encodeStateAsUpdate(document);
    } catch {
      throw new InvalidDocumentUpdateError("Invalid Yjs state vector");
    }
  }

  async applyUpdate(sessionId: SessionId, update: Uint8Array): Promise<void> {
    let decoded: ReturnType<typeof Y.decodeUpdate>;

    try {
      decoded = Y.decodeUpdate(update);
    } catch {
      throw new InvalidDocumentUpdateError("Invalid Yjs document update");
    }

    let insertedLength = 0;

    for (const struct of decoded.structs) {
      if (struct instanceof Y.Item) {
        if (
          typeof struct.parent === "string" &&
          struct.parent !== DOCUMENT_TEXT_KEY
        ) {
          throw new InvalidDocumentUpdateError(
            "Only the shared plain-text document is supported",
          );
        }

        insertedLength += struct.length;
      }
    }

    const document = this.getOrCreate(sessionId);
    const currentLength = document.getText(DOCUMENT_TEXT_KEY).length;

    if (currentLength + insertedLength > this.maxDocumentCharacters) {
      const candidate = new Y.Doc();
      const candidateContent = candidate.getText(DOCUMENT_TEXT_KEY);

      try {
        Y.applyUpdate(candidate, Y.encodeStateAsUpdate(document));
        Y.applyUpdate(candidate, update);

        if (candidateContent.length > this.maxDocumentCharacters) {
          throw new DocumentTooLargeError(
            `Document cannot exceed ${this.maxDocumentCharacters} characters`,
          );
        }
      } catch (error) {
        if (error instanceof DocumentTooLargeError) {
          throw error;
        }

        throw new InvalidDocumentUpdateError("Invalid Yjs document update");
      } finally {
        candidate.destroy();
      }
    }

    try {
      Y.applyUpdate(document, update);
    } catch {
      throw new InvalidDocumentUpdateError("Invalid Yjs document update");
    }
  }

  async flushAll(): Promise<void> {}

  async discard(sessionId: SessionId): Promise<void> {
    const document = this.documents.get(sessionId);
    document?.destroy();
    this.documents.delete(sessionId);
  }

  private getOrCreate(sessionId: SessionId): Y.Doc {
    let document = this.documents.get(sessionId);

    if (!document) {
      document = new Y.Doc();
      document.getText(DOCUMENT_TEXT_KEY);
      this.documents.set(sessionId, document);
    }

    return document;
  }
}
