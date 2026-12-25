import {
  customType,
  datetime,
  index,
  mysqlTable,
} from "drizzle-orm/mysql-core";

const sessionIdColumn = customType<{ data: string; driverData: string }>({
  dataType: () => "varchar(6) CHARACTER SET ascii COLLATE ascii_bin",
});

const longblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "longblob",
});

export const sessions = mysqlTable(
  "sessions",
  {
    id: sessionIdColumn("id").primaryKey(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 }).notNull(),
    expiresAt: datetime("expires_at", { mode: "date", fsp: 3 }).notNull(),
    documentState: longblob("document_state"),
  },
  (table) => [index("sessions_expires_at_idx").on(table.expiresAt)],
);
