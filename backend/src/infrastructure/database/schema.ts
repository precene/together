import {
  customType,
  index,
  pgTable,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const sessions = pgTable(
  "sessions",
  {
    id: varchar("id", { length: 6 }).primaryKey(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    documentState: bytea("document_state"),
  },
  (table) => [index("sessions_expires_at_idx").on(table.expiresAt)],
);
