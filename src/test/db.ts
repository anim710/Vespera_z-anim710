import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export type TestDatabase = {
  db: PostgresJsDatabase;
  url: string;
  stop: () => Promise<void>;
};

/** Fresh Postgres in Docker with all migrations applied (integration tests only). */
export async function startTestDatabase(): Promise<TestDatabase> {
  const container = await new PostgreSqlContainer(
    "postgres:17.5-alpine",
  ).start();
  const url = container.getConnectionUri();
  const client = postgres(url, { onnotice: () => {} });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  return {
    db,
    url,
    stop: async () => {
      await client.end();
      await container.stop();
    },
  };
}
