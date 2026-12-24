import { describe, expect, it } from "vitest";
import * as Y from "yjs";

import {
  DocumentTooLargeError,
  InvalidDocumentUpdateError,
} from "../../src/modules/sessions/application/collaborative-document-store.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import {
  DOCUMENT_TEXT_KEY,
  InMemoryYjsDocumentStore,
} from "../../src/modules/sessions/infrastructure/in-memory-yjs-document-store.js";

describe("InMemoryYjsDocumentStore", () => {
  const sessionId = toSessionId("5QEZBq");

  it("synchronizes the canonical plain-text document", async () => {
    const store = new InMemoryYjsDocumentStore();
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "hello");

    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));

    const receivingDocument = new Y.Doc();
    Y.applyUpdate(receivingDocument, await store.encodeState(sessionId));
    expect(receivingDocument.getText(DOCUMENT_TEXT_KEY).toString()).toBe(
      "hello",
    );
  });

  it("merges concurrent updates into one canonical state", async () => {
    const store = new InMemoryYjsDocumentStore();
    const first = new Y.Doc();
    const second = new Y.Doc();

    first.getText(DOCUMENT_TEXT_KEY).insert(0, "first");
    second.getText(DOCUMENT_TEXT_KEY).insert(0, "second");
    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(first));
    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(second));

    const result = new Y.Doc();
    Y.applyUpdate(result, await store.encodeState(sessionId));
    const text = result.getText(DOCUMENT_TEXT_KEY).toString();

    expect(text).toContain("first");
    expect(text).toContain("second");
  });

  it("returns only state missing from a supplied state vector", async () => {
    const store = new InMemoryYjsDocumentStore();
    const client = new Y.Doc();
    client.getText(DOCUMENT_TEXT_KEY).insert(0, "already synchronized");
    const update = Y.encodeStateAsUpdate(client);
    await store.applyUpdate(sessionId, update);

    const fullState = await store.encodeState(sessionId);
    const missingState = await store.encodeState(
      sessionId,
      Y.encodeStateVector(client),
    );

    expect(missingState.byteLength).toBeLessThan(fullState.byteLength);
  });

  it("rejects malformed Yjs updates", async () => {
    const store = new InMemoryYjsDocumentStore();

    await expect(
      store.applyUpdate(sessionId, new Uint8Array([255])),
    ).rejects.toBeInstanceOf(InvalidDocumentUpdateError);
  });

  it("rejects documents above the configured character limit", async () => {
    const store = new InMemoryYjsDocumentStore(5);
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "123456");

    await expect(
      store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source)),
    ).rejects.toBeInstanceOf(DocumentTooLargeError);
  });

  it("rejects updates targeting unsupported shared types", async () => {
    const store = new InMemoryYjsDocumentStore();
    const source = new Y.Doc();
    source.getMap("metadata").set("title", "nope");

    await expect(
      store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source)),
    ).rejects.toBeInstanceOf(InvalidDocumentUpdateError);
  });

  it("allows replacing text at the character limit without exceeding it", async () => {
    const store = new InMemoryYjsDocumentStore(5);
    const source = new Y.Doc();
    const text = source.getText(DOCUMENT_TEXT_KEY);
    text.insert(0, "12345");
    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));

    const vector = Y.encodeStateVector(source);
    source.transact(() => {
      text.delete(0, 2);
      text.insert(0, "ab");
    });
    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source, vector));

    const result = new Y.Doc();
    Y.applyUpdate(result, await store.encodeState(sessionId));
    expect(result.getText(DOCUMENT_TEXT_KEY).toString()).toBe("ab345");
  });
});
