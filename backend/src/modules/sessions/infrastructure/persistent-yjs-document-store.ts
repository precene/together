import type { CollaborativeDocumentStore } from "../application/collaborative-document-store.js";
import type { DocumentSnapshotRepository } from "../application/document-snapshot-repository.js";
import type { SessionId } from "../domain/session-id.js";
import {
  InMemoryYjsDocumentStore,
  MAX_DOCUMENT_CHARACTERS,
} from "./in-memory-yjs-document-store.js";

const DEFAULT_SAVE_DEBOUNCE_MILLISECONDS = 500;

export type PersistentYjsDocumentStoreOptions = {
  saveDebounceMilliseconds?: number;
  maxDocumentCharacters?: number;
  onPersistenceError?: (error: unknown, sessionId: SessionId) => void;
};

export class PersistentYjsDocumentStore implements CollaborativeDocumentStore {
  private readonly cache: InMemoryYjsDocumentStore;
  private readonly initializedSessions = new Set<SessionId>();
  private readonly initializationTasks = new Map<SessionId, Promise<void>>();
  private readonly versions = new Map<SessionId, number>();
  private readonly dirtySessions = new Set<SessionId>();
  private readonly saveTimers = new Map<SessionId, NodeJS.Timeout>();
  private readonly saveDebounceMilliseconds: number;
  private readonly onPersistenceError: (
    error: unknown,
    sessionId: SessionId,
  ) => void;

  constructor(
    private readonly snapshotRepository: DocumentSnapshotRepository,
    options: PersistentYjsDocumentStoreOptions = {},
  ) {
    this.cache = new InMemoryYjsDocumentStore(
      options.maxDocumentCharacters ?? MAX_DOCUMENT_CHARACTERS,
    );
    this.saveDebounceMilliseconds =
      options.saveDebounceMilliseconds ?? DEFAULT_SAVE_DEBOUNCE_MILLISECONDS;
    this.onPersistenceError = options.onPersistenceError ?? (() => undefined);
  }

  async encodeState(
    sessionId: SessionId,
    stateVector?: Uint8Array,
  ): Promise<Uint8Array> {
    await this.ensureInitialized(sessionId);
    return this.cache.encodeState(sessionId, stateVector);
  }

  async applyUpdate(sessionId: SessionId, update: Uint8Array): Promise<void> {
    await this.ensureInitialized(sessionId);
    await this.cache.applyUpdate(sessionId, update);
    this.versions.set(sessionId, (this.versions.get(sessionId) ?? 0) + 1);
    this.dirtySessions.add(sessionId);
    this.scheduleSave(sessionId);
  }

  async flushAll(): Promise<void> {
    for (const timer of this.saveTimers.values()) {
      clearTimeout(timer);
    }
    this.saveTimers.clear();

    await Promise.all(
      [...this.dirtySessions].map((sessionId) => this.persist(sessionId)),
    );
  }

  async discard(sessionId: SessionId): Promise<void> {
    const timer = this.saveTimers.get(sessionId);

    if (timer) {
      clearTimeout(timer);
      this.saveTimers.delete(sessionId);
    }

    const initializationTask = this.initializationTasks.get(sessionId);

    if (initializationTask) {
      try {
        await initializationTask;
      } catch {
        // Ignore initialization failure while discarding the session.
      }
    }

    this.dirtySessions.delete(sessionId);
    this.versions.delete(sessionId);
    this.initializedSessions.delete(sessionId);
    await this.cache.discard(sessionId);
  }

  async evict(sessionId: SessionId): Promise<void> {
    const timer = this.saveTimers.get(sessionId);

    if (timer) {
      clearTimeout(timer);
      this.saveTimers.delete(sessionId);
    }

    const initializationTask = this.initializationTasks.get(sessionId);

    if (initializationTask) {
      try {
        await initializationTask;
      } catch {
        // Nothing to persist if initialization failed.
      }
    }

    if (this.dirtySessions.has(sessionId)) {
      await this.persist(sessionId);
    }

    if (this.dirtySessions.has(sessionId) || this.saveTimers.has(sessionId)) {
      // A new update arrived while flushing; keep the session active in memory.
      return;
    }

    this.versions.delete(sessionId);
    this.initializedSessions.delete(sessionId);
    await this.cache.discard(sessionId);
  }

  private async ensureInitialized(sessionId: SessionId): Promise<void> {
    if (this.initializedSessions.has(sessionId)) {
      return;
    }

    const existingTask = this.initializationTasks.get(sessionId);

    if (existingTask) {
      await existingTask;
      return;
    }

    const task = this.initialize(sessionId);
    this.initializationTasks.set(sessionId, task);

    try {
      await task;
      this.initializedSessions.add(sessionId);
    } finally {
      this.initializationTasks.delete(sessionId);
    }
  }

  private async initialize(sessionId: SessionId): Promise<void> {
    const snapshot = await this.snapshotRepository.load(sessionId);

    if (snapshot) {
      await this.cache.applyUpdate(sessionId, snapshot);
    }
  }

  private scheduleSave(sessionId: SessionId): void {
    const existingTimer = this.saveTimers.get(sessionId);

    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.saveTimers.delete(sessionId);
      void this.persist(sessionId).catch((error: unknown) => {
        this.onPersistenceError(error, sessionId);
        if (
          this.dirtySessions.has(sessionId) &&
          this.initializedSessions.has(sessionId)
        ) {
          this.scheduleSave(sessionId);
        }
      });
    }, this.saveDebounceMilliseconds);

    timer.unref();
    this.saveTimers.set(sessionId, timer);
  }

  private async persist(sessionId: SessionId): Promise<void> {
    if (
      !this.dirtySessions.has(sessionId) ||
      !this.initializedSessions.has(sessionId)
    ) {
      return;
    }

    const version = this.versions.get(sessionId) ?? 0;
    const snapshot = await this.cache.encodeState(sessionId);
    await this.snapshotRepository.save(sessionId, snapshot);

    if (!this.initializedSessions.has(sessionId)) {
      return;
    }

    if ((this.versions.get(sessionId) ?? 0) === version) {
      this.dirtySessions.delete(sessionId);
    } else if (!this.saveTimers.has(sessionId)) {
      this.scheduleSave(sessionId);
    }
  }
}
