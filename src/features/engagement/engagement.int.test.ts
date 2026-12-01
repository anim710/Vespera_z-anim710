import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createEngagementService, EngagementError } from "./service";

let testDb: TestDatabase;
let engagement: ReturnType<typeof createEngagementService>;
let posts: ReturnType<typeof createPostService>;
let ann: { id: string };
let bob: { id: string };

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_e` })
    .returning({ id: users.id });
  return user;
}

async function publishedPost(title: string) {
  const post = await posts.createDraft(ann.id, {
    title,
    contentMd: "x",
    tags: [],
  });
  await posts.publish(ann.id, post.id);
  return post;
}

async function expectEngagementError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(EngagementError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  engagement = createEngagementService({ db: testDb.db });
  posts = createPostService({ db: testDb.db });
  ann = await createUser("ann");
  bob = await createUser("bob");
});

afterAll(async () => {
  await testDb?.stop();
});

describe("reactions", () => {
  it("toggles on and off, counting each reader once per type", async () => {
    const post = await publishedPost("Reactable");

    expect(await engagement.toggleReaction(bob.id, post.id, "like")).toBe(true);
    expect(await engagement.toggleReaction(ann.id, post.id, "like")).toBe(true);
    expect(await engagement.toggleReaction(bob.id, post.id, "fire")).toBe(true);
    expect(await engagement.getSummary(post.id, bob.id)).toEqual({
      counts: { like: 2, unicorn: 0, fire: 1 },
      mine: ["fire", "like"],
      bookmarked: false,
    });

    expect(await engagement.toggleReaction(bob.id, post.id, "like")).toBe(
      false,
    );
    expect((await engagement.getSummary(post.id, bob.id)).counts.like).toBe(1);
  });

  it("refuses drafts and unknown reaction types", async () => {
    const draft = await posts.createDraft(ann.id, {
      title: "D",
      contentMd: "x",
      tags: [],
    });
    await expectEngagementError(
      engagement.toggleReaction(bob.id, draft.id, "like"),
      "NOT_FOUND",
    );
    const post = await publishedPost("Typed");
    await expectEngagementError(
      engagement.toggleReaction(bob.id, post.id, "angry"),
      "INVALID",
    );
  });

  it("shows counts to signed-out readers without a personal state", async () => {
    const post = await publishedPost("Public counts");
    await engagement.toggleReaction(bob.id, post.id, "unicorn");
    expect(await engagement.getSummary(post.id, null)).toEqual({
      counts: { like: 0, unicorn: 1, fire: 0 },
      mine: [],
      bookmarked: false,
    });
  });
});

describe("bookmarks", () => {
  it("keeps a private reading list, newest first, published posts only", async () => {
    const first = await publishedPost("Read later 1");
    const second = await publishedPost("Read later 2");

    expect(await engagement.toggleBookmark(bob.id, first.id)).toBe(true);
    expect(await engagement.toggleBookmark(bob.id, second.id)).toBe(true);
    await engagement.toggleBookmark(ann.id, first.id);

    const list = await engagement.listBookmarks(bob.id);
    expect(list.map((p) => p.title)).toEqual(["Read later 2", "Read later 1"]);
    expect((await engagement.getSummary(first.id, bob.id)).bookmarked).toBe(
      true,
    );

    await posts.unpublish(ann.id, second.id);
    expect(
      (await engagement.listBookmarks(bob.id)).map((p) => p.title),
    ).toEqual(["Read later 1"]);

    expect(await engagement.toggleBookmark(bob.id, first.id)).toBe(false);
  });

  it("removes reactions and bookmarks along with a deleted post", async () => {
    const post = await publishedPost("Short-lived");
    await engagement.toggleReaction(bob.id, post.id, "like");
    await engagement.toggleBookmark(bob.id, post.id);
    await posts.remove(ann.id, post.id);
    expect(
      (await engagement.listBookmarks(bob.id)).map((p) => p.id),
    ).not.toContain(post.id);
  });
});
