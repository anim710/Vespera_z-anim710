import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { parseEnv } from "@/lib/env";

const CONNECT_TIMEOUT_SECONDS = 5;

let db: PostgresJsDatabase | undefined;

// Lazy so `next build` can import routes without a database configured.
export function getDb(): PostgresJsDatabase {
  if (!db) {
    const { DATABASE_URL } = parseEnv(process.env);
    db = drizzle(
      postgres(DATABASE_URL, { connect_timeout: CONNECT_TIMEOUT_SECONDS }),
    );
  }
  return db;
}
