/**
 * Makes an existing user an admin: `npm run admin:grant -- someone@example.com`.
 * The only way to become admin; deliberately not reachable from the web app.
 * Uses DATABASE_URL (from the environment or .env.local).
 */
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { AdminError, createAdminService } from "../src/features/admin/service";
import { databaseUrl } from "../src/lib/env";

loadEnvConfig(process.cwd());

const email = z.email().safeParse(process.argv[2]);
if (!email.success) {
  console.error("Usage: npm run admin:grant -- <email>");
  process.exit(1);
}

const url = databaseUrl.parse(process.env.DATABASE_URL);
// Show where we are about to write, without printing credentials.
console.log(`Database host: ${new URL(url).host}`);

const client = postgres(url, { onnotice: () => {} });

createAdminService({ db: drizzle(client) })
  .grantAdmin(email.data)
  .then(() => console.log(`${email.data} is now an admin.`))
  .catch((error) => {
    console.error(error instanceof AdminError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => client.end());
