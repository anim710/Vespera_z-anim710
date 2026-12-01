/**
 * Local demo data: 3 authors and 25 published posts, created through the real
 * post service so HTML is rendered and sanitized exactly like user posts.
 * Run with `npm run db:seed` (reads DATABASE_URL from .env.local).
 */
import { loadEnvConfig } from "@next/env";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { posts, users } from "../src/db/schema";
import { createPostService } from "../src/features/posts/service";
import { databaseUrl } from "../src/lib/env";

loadEnvConfig(process.cwd());

const url = databaseUrl.parse(process.env.DATABASE_URL);
// Never seed a shared or production database by accident.
if (
  process.env.NODE_ENV === "production" ||
  !/@(localhost|127\.0\.0\.1)[:/]/.test(url)
) {
  console.error(
    "Refusing to seed: only a localhost database outside production.",
  );
  process.exit(1);
}

const AUTHORS = [
  { name: "Ada Park", username: "ada_demo" },
  { name: "Lin Okafor", username: "lin_demo" },
  { name: "Sam Rivera", username: "sam_demo" },
];
const TAGS = [
  "javascript",
  "react",
  "nextjs",
  "postgres",
  "rust",
  "career",
  "testing",
];
const TOPICS = [
  "Cursor pagination without tears",
  "Why I stopped using OFFSET",
  "Server Components in practice",
  "Testing with a real Postgres",
  "Notes on Rust error handling",
  "Writing docs people read",
  "Zod at the trust boundary",
];
const POST_COUNT = 25;
const DAY_MS = 86_400_000;

const client = postgres(url, { onnotice: () => {} });
const db = drizzle(client);
const service = createPostService({ db });

async function main() {
  const emails = AUTHORS.map((a) => `${a.username}@example.com`);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.email, emails));
  if (existing.length > 0) {
    console.log("Demo data already present; nothing to do.");
    return;
  }

  const authors = await db
    .insert(users)
    .values(
      AUTHORS.map((a) => ({
        ...a,
        email: `${a.username}@example.com`,
        emailVerified: true,
      })),
    )
    .returning({ id: users.id });

  const now = Date.now();
  for (let i = 0; i < POST_COUNT; i++) {
    const author = authors[i % authors.length];
    const draft = await service.createDraft(author.id, {
      title: `${TOPICS[i % TOPICS.length]} (part ${i + 1})`,
      contentMd: `## Part ${i + 1}\n\nDemo post for local development.\n\n- point one\n- point two\n\n\`\`\`ts\nconsole.log(${i});\n\`\`\``,
      tags: [TAGS[i % TAGS.length], TAGS[(i + 3) % TAGS.length]],
    });
    await service.publish(author.id, draft.id);
    // Spread publish dates over the last 25 days so the feed has an order.
    await db
      .update(posts)
      .set({ publishedAt: new Date(now - i * DAY_MS) })
      .where(eq(posts.id, draft.id));
  }
  console.log(`Seeded ${authors.length} authors and ${POST_COUNT} posts.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => client.end());
