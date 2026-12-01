import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // Integration tests start a Postgres container; allow for image pulls.
    hookTimeout: 120_000,
    // e2e/ belongs to Playwright, which has its own runner.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
