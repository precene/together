import type { SessionId } from "../domain/session-id.js";

export interface DocumentSnapshotRepository {
  load(sessionId: SessionId): Promise<Uint8Array | null>;
  save(sessionId: SessionId, snapshot: Uint8Array): Promise<void>;
}
