import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { createPool, type Pool } from "mysql2/promise";

import * as schema from "./schema.js";

export type Database = MySql2Database<typeof schema>;

export type DatabaseConnection = {
  database: Database;
  pool: Pool;
};

export function createDatabaseConnection(
  connectionString: string,
): DatabaseConnection {
  const pool = createPool({
    uri: connectionString,
    timezone: "Z",
  });
  const database = drizzle({ client: pool, schema, mode: "default" });

  return { database, pool };
}
