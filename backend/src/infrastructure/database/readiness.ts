import type { Pool } from "mysql2/promise";

export function createDatabaseReadinessCheck(pool: Pool): () => Promise<void> {
  return async () => {
    await pool.query("SELECT 1");
  };
}
