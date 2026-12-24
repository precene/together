import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

export type DatabaseConnection = {
  database: Database;
  pool: Pool;
};

export function createDatabaseConnection(
  connectionString: string,
): DatabaseConnection {
  const pool = new Pool({ connectionString });
  const database = drizzle({ client: pool, schema });

  return { database, pool };
}
