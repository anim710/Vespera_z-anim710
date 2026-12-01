import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createCommentService } from "@/features/comments/service";
import { createEngagementService } from "@/features/engagement/service";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createNotificationService } from "./service";

let testDb: TestDatabase;
let service: ReturnType<typeof createNotificationService>;
let postService: ReturnType<typeof createPostService>;
let commentService: ReturnType<typeof createCommentService>;
let engagement: ReturnType<typeof createEngagementService>;

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_n` })
    .returning({ id: users.id, username: users.username });
  return user;
}

async function livePost(authorId: string, title: string) {
  const post = await postService.createDraft(authorId, {
    title,
    contentMd: "Body",
    tags: [],
  });
  await postService.publish(authorId, post.id);
  return post;
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  service = createNotificationService({ db: testDb.db });
  postService = createPostService({ db: testDb.db });
  commentService = createCommentService({ db: testDb.db });
  engagement = createEngagementService({ db: testDb.db });
});

afterAll(async () => {
  await testDb?.stop();
});

describe("notifications", () => {
  it("tells authors about comments and replies, never about their own", async () => {
    const ann = await createUser("ann");
    const bob = await createUser("bob");
    const post = await livePost(ann.id, "Ann's post");

    const top = await commentService.create(bob.id, post.id, { body: "Nice" });
    await commentService.create(ann.id, post.id, {
      body: "Thanks",
      parentId: top.id,
    });
    await commentService.create(ann.id, post.id, { body: "Self comment" });

    const forAnn = await service.list(ann.id);
    expect(forAnn).toHaveLength(1);
    expect(forAnn[0]).toMatchObject({
      type: "comment",
      actorUsername: bob.username,
      postTitle: "Ann's post",
      postSlug: post.slug,
      postAuthorUsername: ann.username,
      read: false,
    });

    const forBob = await service.list(bob.id);
    expect(forBob).toHaveLength(1);
    expect(forBob[0]).toMatchObject({
      type: "reply",
      actorUsername: ann.username,
    });
  });

  it("hides the title of a post that is no longer public, except from its author", async () => {
    const gus = await createUser("gus");
    const hal = await createUser("hal");
    const post = await livePost(gus.id, "Soon private");
    const top = await commentService.create(hal.id, post.id, { body: "Q" });
    await commentService.create(gus.id, post.id, {
      body: "A",
      parentId: top.id,
    });
    await postService.unpublish(gus.id, post.id);

    const [forHal] = await service.list(hal.id);
    expect(forHal).toMatchObject({ type: "reply", postTitle: null });
    const [forGus] = await service.list(gus.id);
    expect(forGus).toMatchObject({
      type: "comment",
      postTitle: "Soon private",
    });
  });

  it("notifies a reaction or follow once, however often it is toggled", async () => {
    const cat = await createUser("cat");
    const dan = await createUser("dan");
    const post = await livePost(cat.id, "Cat's post");

    for (let i = 0; i < 3; i++) {
      await engagement.toggleReaction(dan.id, post.id, "like");
      await engagement.toggleFollowUser(dan.id, cat.username);
    }
    await engagement.toggleReaction(cat.id, post.id, "like");

    const types = (await service.list(cat.id)).map((n) => n.type).sort();
    expect(types).toEqual(["follow", "reaction"]);
  });

  it("counts unread and marks everything read", async () => {
    const eve = await createUser("eve");
    const fay = await createUser("fay");
    const post = await livePost(eve.id, "Eve's post");
    await commentService.create(fay.id, post.id, { body: "One" });
    await commentService.create(fay.id, post.id, { body: "Two" });

    expect(await service.unreadCount(eve.id)).toBe(2);
    await service.markAllRead(eve.id);
    expect(await service.unreadCount(eve.id)).toBe(0);
    expect((await service.list(eve.id)).every((n) => n.read)).toBe(true);
    // Only the caller's own notifications are touched.
    expect(await service.unreadCount(fay.id)).toBe(0);
  });
});
