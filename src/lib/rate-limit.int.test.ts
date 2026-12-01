import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { consumeRateLimit } from "./rate-limit";

let testDb: TestDatabase;
const rule = { max: 5, windowMs: 60_000 };

beforeAll(async () => {
  testDb = await startTestDatabase();
});

afterAll(async () => {
  await testDb?.stop();
});

async function hits(key: string, count: number, now: number) {
  const results: boolean[] = [];
  for (let i = 0; i < count; i++) {
    results.push(await consumeRateLimit(testDb.db, key, rule, now));
  }
  return results;
}

describe("consumeRateLimit", () => {
  it("allows up to the limit within a window, then blocks", async () => {
    const results = await hits("app:test:a", 7, 1_000_000);
    expect(results).toEqual([true, true, true, true, true, false, false]);
  });

  it("starts a fresh window once the old one has passed", async () => {
    await hits("app:test:b", 6, 2_000_000);
    expect(
      await consumeRateLimit(testDb.db, "app:test:b", rule, 2_000_000 + 59_999),
    ).toBe(false);
    expect(
      await consumeRateLimit(testDb.db, "app:test:b", rule, 2_000_000 + 60_001),
    ).toBe(true);
  });

  it("keeps separate counters per key", async () => {
    await hits("app:test:c", 5, 3_000_000);
    expect(
      await consumeRateLimit(testDb.db, "app:test:c", rule, 3_000_000),
    ).toBe(false);
    expect(
      await consumeRateLimit(testDb.db, "app:test:d", rule, 3_000_000),
    ).toBe(true);
  });

  it("lets exactly `max` through when requests arrive at the same time", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        consumeRateLimit(testDb.db, "app:test:race", rule, 4_000_000),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(5);
  });
});
