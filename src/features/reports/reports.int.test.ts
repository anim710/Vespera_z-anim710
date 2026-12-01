import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comments as commentsTable, posts, reports, users } from "@/db/schema";
import { createCommentService } from "@/features/comments/service";
import { createPostService, PostError } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createReportService, ReportError } from "./service";

let testDb: TestDatabase;
let service: ReturnType<typeof createReportService>;
let postService: ReturnType<typeof createPostService>;
let commentService: ReturnType<typeof createCommentService>;
let ann: { id: string };
let bob: { id: string };
let cat: { id: string };
let mod: { id: string };

async function createUser(
  name: string,
  role: "author" | "moderator" = "author",
) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_r`, role })
    .returning({ id: users.id });
  return user;
}

async function livePost(authorId: string, title = "Post") {
  const post = await postService.createDraft(authorId, {
    title,
    contentMd: "Body",
    tags: [],
  });
  await postService.publish(authorId, post.id);
  return post.id;
}

async function expectReportError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ReportError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  service = createReportService({ db: testDb.db });
  postService = createPostService({ db: testDb.db });
  commentService = createCommentService({ db: testDb.db });
  ann = await createUser("ann");
  bob = await createUser("bob");
  cat = await createUser("cat");
  mod = await createUser("mod", "moderator");
});

afterAll(async () => {
  await testDb?.stop();
});

describe("reporting", () => {
  it("records one report per person per target, ignoring repeats", async () => {
    const postId = await livePost(ann.id);
    const input = { target: "post", targetId: postId, reason: "spam" };
    await service.report(bob.id, { ...input, details: " Buy now links " });
    await service.report(bob.id, input);

    const rows = await testDb.db
      .select()
      .from(reports)
      .where(eq(reports.postId, postId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      reporterId: bob.id,
      reason: "spam",
      details: "Buy now links",
      status: "open",
    });
  });

  it("refuses own content, drafts, deleted comments and bad input", async () => {
    const postId = await livePost(ann.id);
    await expectReportError(
      service.report(ann.id, {
        target: "post",
        targetId: postId,
        reason: "spam",
      }),
      "INVALID",
    );

    const draft = await postService.createDraft(ann.id, {
      title: "Draft",
      contentMd: "x",
      tags: [],
    });
    await expectReportError(
      service.report(bob.id, {
        target: "post",
        targetId: draft.id,
        reason: "spam",
      }),
      "NOT_FOUND",
    );

    const comment = await commentService.create(ann.id, postId, { body: "Hi" });
    await commentService.remove(ann.id, comment.id);
    await expectReportError(
      service.report(bob.id, {
        target: "comment",
        targetId: comment.id,
        reason: "spam",
      }),
      "NOT_FOUND",
    );

    for (const bad of [
      { target: "user", targetId: postId, reason: "spam" },
      { target: "post", targetId: postId, reason: "boring" },
      { target: "post", targetId: "not-a-uuid", reason: "spam" },
      {
        target: "post",
        targetId: postId,
        reason: "other",
        details: "x".repeat(501),
      },
    ]) {
      await expectReportError(service.report(bob.id, bad), "INVALID");
    }
  });
});

describe("moderation queue", () => {
  it("is for moderators and admins only", async () => {
    await expectReportError(service.listOpen(bob.id), "FORBIDDEN");
    await expectReportError(
      service.resolve(bob.id, crypto.randomUUID(), "dismiss"),
      "FORBIDDEN",
    );
  });

  it("removing a post archives it for good and closes every report on it", async () => {
    const postId = await livePost(ann.id, "Spammy");
    await service.report(bob.id, {
      target: "post",
      targetId: postId,
      reason: "spam",
    });
    await service.report(cat.id, {
      target: "post",
      targetId: postId,
      reason: "other",
    });

    const queue = await service.listOpen(mod.id);
    const item = queue.find((r) => r.postId === postId);
    expect(item).toMatchObject({ postTitle: "Spammy", reason: "spam" });

    await service.resolve(mod.id, item!.id, "remove");

    const [post] = await testDb.db
      .select({ status: posts.status })
      .from(posts)
      .where(eq(posts.id, postId));
    expect(post.status).toBe("archived");
    const statuses = await testDb.db
      .select({ status: reports.status, resolvedBy: reports.resolvedBy })
      .from(reports)
      .where(eq(reports.postId, postId));
    expect(statuses).toEqual([
      { status: "removed", resolvedBy: mod.id },
      { status: "removed", resolvedBy: mod.id },
    ]);
    expect(
      (await service.listOpen(mod.id)).some((r) => r.postId === postId),
    ).toBe(false);

    // The author can't simply publish it again, nor unpublish first to get a draft.
    await expect(postService.publish(ann.id, postId)).rejects.toBeInstanceOf(
      PostError,
    );
    await expect(postService.unpublish(ann.id, postId)).rejects.toBeInstanceOf(
      PostError,
    );
    await expect(postService.publish(ann.id, postId)).rejects.toBeInstanceOf(
      PostError,
    );
    const [after] = await testDb.db
      .select({ status: posts.status })
      .from(posts)
      .where(eq(posts.id, postId));
    expect(after.status).toBe("archived");
  });

  it("removing a comment soft-deletes it; dismissing leaves content alone", async () => {
    const postId = await livePost(ann.id);
    const rude = await commentService.create(bob.id, postId, { body: "Rude" });
    const fine = await commentService.create(bob.id, postId, { body: "Fine" });
    await service.report(ann.id, {
      target: "comment",
      targetId: rude.id,
      reason: "harassment",
    });
    await service.report(ann.id, {
      target: "comment",
      targetId: fine.id,
      reason: "spam",
    });

    const queue = await service.listOpen(mod.id);
    const rudeReport = queue.find((r) => r.commentId === rude.id)!;
    const fineReport = queue.find((r) => r.commentId === fine.id)!;
    expect(rudeReport.commentBody).toBe("Rude");

    await service.resolve(mod.id, rudeReport.id, "remove");
    await service.resolve(mod.id, fineReport.id, "dismiss");

    const rows = await testDb.db
      .select({ id: commentsTable.id, deletedAt: commentsTable.deletedAt })
      .from(commentsTable)
      .where(eq(commentsTable.postId, postId));
    const byId = new Map(rows.map((r) => [r.id, r.deletedAt]));
    expect(byId.get(rude.id)).not.toBeNull();
    expect(byId.get(fine.id)).toBeNull();

    // Already handled: a second decision on the same report is a no-op NOT_FOUND.
    await expectReportError(
      service.resolve(mod.id, fineReport.id, "remove"),
      "NOT_FOUND",
    );
  });
});
