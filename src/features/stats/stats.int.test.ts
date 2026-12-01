import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createCommentService } from "@/features/comments/service";
import { createEngagementService } from "@/features/engagement/service";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createStatsService } from "./service";

let testDb: TestDatabase;
let stats: ReturnType<typeof createStatsService>;

beforeAll(async () => {
  testDb = await startTestDatabase();
  stats = createStatsService({ db: testDb.db });
});

afterAll(async () => {
  await testDb?.stop();
});

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_s` })
    .returning({ id: users.id });
  return user;
}

describe("author stats", () => {
  it("totals views, reactions and live comments per post, for the author only", async () => {
    const posts = createPostService({ db: testDb.db });
    const comments = createCommentService({ db: testDb.db });
    const engagement = createEngagementService({ db: testDb.db });
    const ann = await createUser("ann");
    const bob = await createUser("bob");

    const post = await posts.createDraft(ann.id, {
      title: "Counted",
      contentMd: "x",
      tags: [],
    });
    await posts.publish(ann.id, post.id);
    const other = await posts.createDraft(bob.id, {
      title: "Not mine",
      contentMd: "x",
      tags: [],
    });

    await stats.recordView(post.id, "2026-12-01");
    await stats.recordView(post.id, "2026-12-01");
    await stats.recordView(post.id, "2026-12-02");
    await engagement.toggleReaction(bob.id, post.id, "like");
    await engagement.toggleReaction(bob.id, post.id, "fire");
    await comments.create(bob.id, post.id, { body: "Nice" });
    const removed = await comments.create(bob.id, post.id, { body: "Oops" });
    await comments.remove(bob.id, removed.id);

    expect(await stats.listForAuthor(ann.id)).toEqual([
      expect.objectContaining({
        id: post.id,
        title: "Counted",
        views: 3,
        reactions: 2,
        comments: 1,
      }),
    ]);
    expect((await stats.listForAuthor(bob.id)).map((r) => r.id)).toEqual([
      other.id,
    ]);
  });
});
