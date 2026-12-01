import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { CommentError, createCommentService } from "./service";

let testDb: TestDatabase;
let comments: ReturnType<typeof createCommentService>;
let posts: ReturnType<typeof createPostService>;
let ann: { id: string };
let bob: { id: string };
let mod: { id: string };
let postId: string;

async function createUser(
  name: string,
  role: "author" | "moderator" = "author",
) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_c`, role })
    .returning({ id: users.id });
  return user;
}

async function expectCommentError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(CommentError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  comments = createCommentService({ db: testDb.db });
  posts = createPostService({ db: testDb.db });
  ann = await createUser("ann");
  bob = await createUser("bob");
  mod = await createUser("mod", "moderator");
  const post = await posts.createDraft(ann.id, {
    title: "P",
    contentMd: "x",
    tags: [],
  });
  await posts.publish(ann.id, post.id);
  postId = post.id;
});

afterAll(async () => {
  await testDb?.stop();
});

describe("comments", () => {
  it("creates comments and replies and returns them as a thread", async () => {
    const top = await comments.create(bob.id, postId, {
      body: "  Great post!  ",
    });
    await comments.create(ann.id, postId, {
      body: "Thanks!",
      parentId: top.id,
    });

    const thread = await comments.listForPost(postId);
    expect(thread).toEqual([
      expect.objectContaining({
        body: "Great post!",
        author: expect.objectContaining({ username: "bob_c" }),
        replies: [expect.objectContaining({ body: "Thanks!" })],
      }),
    ]);
  });

  it("rejects comments on drafts, foreign parents, bad bodies and unknown fields", async () => {
    const draft = await posts.createDraft(ann.id, {
      title: "D",
      contentMd: "x",
      tags: [],
    });
    await expectCommentError(
      comments.create(bob.id, draft.id, { body: "hi" }),
      "NOT_FOUND",
    );

    const other = await posts.createDraft(ann.id, {
      title: "O",
      contentMd: "x",
      tags: [],
    });
    await posts.publish(ann.id, other.id);
    const elsewhere = await comments.create(bob.id, other.id, {
      body: "there",
    });
    await expectCommentError(
      comments.create(bob.id, postId, { body: "x", parentId: elsewhere.id }),
      "INVALID",
    );

    await expectCommentError(
      comments.create(bob.id, postId, { body: "   " }),
      "INVALID",
    );
    await expectCommentError(
      comments.create(bob.id, postId, { body: "x".repeat(5001) }),
      "INVALID",
    );
    await expectCommentError(
      comments.create(bob.id, postId, { body: "x", authorId: ann.id }),
      "INVALID",
    );
  });

  it("lets only the author edit a comment", async () => {
    const mine = await comments.create(bob.id, postId, { body: "typo" });
    await expectCommentError(
      comments.edit(ann.id, mine.id, { body: "hacked" }),
      "NOT_FOUND",
    );
    await comments.edit(bob.id, mine.id, { body: "fixed" });
    const thread = await comments.listForPost(postId);
    expect(JSON.stringify(thread)).toContain("fixed");
    expect(JSON.stringify(thread)).not.toContain("hacked");
  });

  it("soft-deletes: a deleted comment with replies stays as a placeholder", async () => {
    const parent = await comments.create(bob.id, postId, {
      body: "to be removed",
    });
    await comments.create(ann.id, postId, {
      body: "reply stays",
      parentId: parent.id,
    });

    await comments.remove(bob.id, parent.id);

    const thread = await comments.listForPost(postId);
    const placeholder = thread.find((c) => c.id === parent.id);
    expect(placeholder).toMatchObject({
      deleted: true,
      body: "",
      author: null,
    });
    expect(placeholder?.replies[0]).toMatchObject({ body: "reply stays" });
    expect(JSON.stringify(thread)).not.toContain("to be removed");
  });

  it("lets moderators delete anyone's comment, but not other regular users", async () => {
    const target = await comments.create(bob.id, postId, { body: "spam" });
    await expectCommentError(comments.remove(ann.id, target.id), "NOT_FOUND");
    await comments.remove(mod.id, target.id);
    expect(JSON.stringify(await comments.listForPost(postId))).not.toContain(
      "spam",
    );
  });
});
