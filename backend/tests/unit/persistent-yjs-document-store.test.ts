import { afterEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import type { DocumentSnapshotRepository } from "../../src/modules/sessions/application/document-snapshot-repository.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { DOCUMENT_TEXT_KEY } from "../../src/modules/sessions/infrastructure/in-memory-yjs-document-store.js";
import { PersistentYjsDocumentStore } from "../../src/modules/sessions/infrastructure/persistent-yjs-document-store.js";

describe("PersistentYjsDocumentStore", () => {
  const sessionId = toSessionId("5QEZBq");

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lazily restores a persisted snapshot", async () => {
    const persistedDocument = new Y.Doc();
    persistedDocument.getText(DOCUMENT_TEXT_KEY).insert(0, "restored");
    const repository: DocumentSnapshotRepository = {
      load: vi.fn().mockResolvedValue(Y.encodeStateAsUpdate(persistedDocument)),
      save: vi.fn(),
    };
    const store = new PersistentYjsDocumentStore(repository);

    const restoredDocument = new Y.Doc();
    Y.applyUpdate(restoredDocument, await store.encodeState(sessionId));

    expect(restoredDocument.getText(DOCUMENT_TEXT_KEY).toString()).toBe(
      "restored",
    );
    expect(repository.load).toHaveBeenCalledOnce();
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("loads a session only once during concurrent access", async () => {
    const repository: DocumentSnapshotRepository = {
      load: vi.fn().mockResolvedValue(null),
      save: vi.fn(),
    };
    const store = new PersistentYjsDocumentStore(repository);

    await Promise.all([
      store.encodeState(sessionId),
      store.encodeState(sessionId),
      store.encodeState(sessionId),
    ]);

    expect(repository.load).toHaveBeenCalledOnce();
  });

  it("debounces rapid updates into one snapshot write", async () => {
    vi.useFakeTimers();
    const save = vi.fn<DocumentSnapshotRepository["save"]>();
    const repository: DocumentSnapshotRepository = {
      load: vi.fn().mockResolvedValue(null),
      save,
    };
    const store = new PersistentYjsDocumentStore(repository, {
      saveDebounceMilliseconds: 500,
    });
    const source = new Y.Doc();
    const text = source.getText(DOCUMENT_TEXT_KEY);

    text.insert(0, "hello");
    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));
    const stateVector = Y.encodeStateVector(source);
    text.insert(text.length, " world");
    await store.applyUpdate(
      sessionId,
      Y.encodeStateAsUpdate(source, stateVector),
    );

    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledOnce();

    const savedDocument = new Y.Doc();
    Y.applyUpdate(savedDocument, save.mock.calls[0]![1]);
    expect(savedDocument.getText(DOCUMENT_TEXT_KEY).toString()).toBe(
      "hello world",
    );
  });

  it("flushes dirty documents immediately during shutdown", async () => {
    const save = vi.fn<DocumentSnapshotRepository["save"]>();
    const repository: DocumentSnapshotRepository = {
      load: vi.fn().mockResolvedValue(null),
      save,
    };
    const store = new PersistentYjsDocumentStore(repository, {
      saveDebounceMilliseconds: 60_000,
    });
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "flush me");

    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));
    await store.flushAll();

    expect(save).toHaveBeenCalledOnce();
  });

  it("flushes dirty state and evicts idle sessions from memory", async () => {
    let persistedSnapshot: Uint8Array | null = null;
    const load = vi.fn<DocumentSnapshotRepository["load"]>(
      async () => persistedSnapshot,
    );
    const save = vi.fn<DocumentSnapshotRepository["save"]>(
      async (_id, snapshot) => {
        persistedSnapshot = snapshot;
      },
    );
    const store = new PersistentYjsDocumentStore(
      { load, save },
      { saveDebounceMilliseconds: 60_000 },
    );
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "evict me");

    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));
    await store.evict(sessionId);

    expect(save).toHaveBeenCalledOnce();

    const restored = new Y.Doc();
    Y.applyUpdate(restored, await store.encodeState(sessionId));
    expect(restored.getText(DOCUMENT_TEXT_KEY).toString()).toBe("evict me");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not re-schedule persistence when discarded during an in-flight save", async () => {
    vi.useFakeTimers();
    let resolveSave!: () => void;
    const save = vi.fn<DocumentSnapshotRepository["save"]>(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const store = new PersistentYjsDocumentStore(
      { load: vi.fn().mockResolvedValue(null), save },
      { saveDebounceMilliseconds: 100 },
    );
    const source = new Y.Doc();
    source.getText(DOCUMENT_TEXT_KEY).insert(0, "in-flight");

    await store.applyUpdate(sessionId, Y.encodeStateAsUpdate(source));
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledOnce();

    await store.discard(sessionId);
    resolveSave();
    await vi.advanceTimersByTimeAsync(500);

    expect(save).toHaveBeenCalledOnce();
  });
});
