import { parseEnv } from "@/lib/env";

// Runs once when the server starts: fail fast on missing or invalid config.
export function register() {
  parseEnv(process.env);
}
