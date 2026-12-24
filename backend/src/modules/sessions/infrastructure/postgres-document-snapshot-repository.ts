import { eq } from "drizzle-orm";

import type { Database } from "../../../infrastructure/database/database.js";
import { sessions } from "../../../infrastructure/database/schema.js";
import type { DocumentSnapshotRepository } from "../application/document-snapshot-repository.js";
import type { SessionId } from "../domain/session-id.js";

export class PostgresDocumentSnapshotRepository implements DocumentSnapshotRepository {
  constructor(private readonly database: Database) {}

  async load(sessionId: SessionId): Promise<Uint8Array | null> {
    const [row] = await this.database
      .select({ documentState: sessions.documentState })
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);

    return row?.documentState ? new Uint8Array(row.documentState) : null;
  }

  async save(sessionId: SessionId, snapshot: Uint8Array): Promise<void> {
    await this.database
      .update(sessions)
      .set({ documentState: Buffer.from(snapshot) })
      .where(eq(sessions.id, sessionId));
  }
}
