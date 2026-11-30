import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { parseEnv } from "./src/lib/env";

// Same .env.local / .env files Next.js reads.
loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: parseEnv(process.env).DATABASE_URL },
  strict: true,
});
