import { sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import type { Executor } from "@/features/posts/repository";
import { uuidv7 } from "@/lib/id";

export type RateLimitRule = { max: number; windowMs: number };

/**
 * Counts one request against `key` and says whether it is allowed (fixed window).
 * One INSERT … ON CONFLICT statement, so concurrent requests can't both slip
 * through the last slot.
 */
export async function consumeRateLimit(
  db: Executor,
  key: string,
  { max, windowMs }: RateLimitRule,
  now: number = Date.now(),
): Promise<boolean> {
  const windowStart = now - windowMs;
  const expired = sql`${rateLimits.lastRequest} < ${windowStart}::bigint`;
  const [row] = await db
    .insert(rateLimits)
    .values({ id: uuidv7(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now}::bigint else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return row.count <= max;
}
