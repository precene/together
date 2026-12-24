import type { Pool } from "pg";

export function createDatabaseReadinessCheck(pool: Pool): () => Promise<void> {
  return async () => {
    await pool.query("select 1");
  };
}
