import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/lib/env";

// Same .env.local / .env files Next.js reads.
loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // Migrations use a direct connection when one exists (Neon sets
  // DATABASE_URL_UNPOOLED); the pooled URL is meant for the app's queries.
  dbCredentials: {
    url: databaseUrl.parse(
      process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
    ),
  },
  strict: true,
});
