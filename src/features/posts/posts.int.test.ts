import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { postTags, posts, users } from "@/db/schema";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createPostService, PostError } from "./service";

let testDb: TestDatabase;
let service: ReturnType<typeof createPostService>;
let ann: { id: string; username: string };
let bob: { id: string; username: string };

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_test` })
    .returning({ id: users.id, username: users.username });
  return user;
}

const validInput = {
  title: "Hello Vespara",
  contentMd: "# Intro\n\nFirst **post** with a [link](https://example.com).",
  tags: ["JavaScript", "next.js", "javascript"],
};

beforeAll(async () => {
  testDb = await startTestDatabase();
  service = createPostService({ db: testDb.db });
  ann = await createUser("ann");
  bob = await createUser("bob");
});

afterAll(async () => {
  await testDb?.stop();
});

async function expectPostError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(PostError);
  await expect(promise).rejects.toMatchObject({ code });
}

describe("post service", () => {
  it("creates a draft with rendered HTML, excerpt, reading time and normalized tags", async () => {
    const post = await service.createDraft(ann.id, validInput);

    expect(post).toMatchObject({
      authorId: ann.id,
      status: "draft",
      publishedAt: null,
      readingMinutes: 1,
      excerpt: "Intro First post with a link.",
      tags: ["javascript", "nextjs"],
    });
    expect(post.slug).toMatch(/^hello-vespara-[a-z0-9]{4}$/);
    expect(post.contentHtml).toContain("<strong>post</strong>");
    expect(post.contentHtml).toContain('rel="nofollow ugc noopener"');
  });

  it("rejects more than 4 tags and unknown fields", async () => {
    await expectPostError(
      service.createDraft(ann.id, {
        ...validInput,
        tags: ["a", "b", "c", "d", "e"],
      }),
      "INVALID",
    );
    await expectPostError(
      service.createDraft(ann.id, { ...validInput, status: "published" }),
      "INVALID",
    );
  });

  it("keeps drafts private and makes published posts readable by username + slug", async () => {
    const draft = await service.createDraft(ann.id, validInput);
    expect(await service.getPublished(ann.username, draft.slug)).toBeNull();

    const published = await service.publish(ann.id, draft.id);
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBeInstanceOf(Date);

    const page = await service.getPublished(ann.username, draft.slug);
    expect(page).toMatchObject({
      title: "Hello Vespara",
      author: { username: ann.username, name: "ann" },
      tags: ["javascript", "nextjs"],
    });
  });

  it("refuses to publish a post with no content", async () => {
    const empty = await service.createDraft(ann.id, {
      ...validInput,
      contentMd: "   ",
    });
    await expectPostError(service.publish(ann.id, empty.id), "INVALID");
  });

  it("hides other people's posts: update, publish, delete and edit-read all say NOT_FOUND", async () => {
    const post = await service.createDraft(ann.id, validInput);

    await expectPostError(
      service.update(bob.id, post.id, { ...validInput, title: "Hijacked" }),
      "NOT_FOUND",
    );
    await expectPostError(service.publish(bob.id, post.id), "NOT_FOUND");
    await expectPostError(service.remove(bob.id, post.id), "NOT_FOUND");
    await expectPostError(service.getForEdit(bob.id, post.id), "NOT_FOUND");
    // A malformed id is a 404 too, not a Postgres "invalid uuid" crash.
    await expectPostError(
      service.getForEdit(ann.id, "not-a-uuid"),
      "NOT_FOUND",
    );

    const [row] = await testDb.db
      .select()
      .from(posts)
      .where(eq(posts.id, post.id));
    expect(row).toMatchObject({ title: "Hello Vespara", status: "draft" });
  });

  it("re-renders content and replaces tags on update, keeping the slug", async () => {
    const post = await service.createDraft(ann.id, validInput);
    const updated = await service.update(ann.id, post.id, {
      title: "Renamed",
      contentMd: "Plain text now.",
      tags: ["react"],
    });

    expect(updated).toMatchObject({
      title: "Renamed",
      slug: post.slug,
      excerpt: "Plain text now.",
      tags: ["react"],
    });
    expect(updated.contentHtml).toBe("<p>Plain text now.</p>");
  });

  it("unpublishes back to a private draft", async () => {
    const post = await service.createDraft(ann.id, validInput);
    await service.publish(ann.id, post.id);
    const draft = await service.unpublish(ann.id, post.id);

    expect(draft.status).toBe("draft");
    expect(await service.getPublished(ann.username, post.slug)).toBeNull();
  });

  it("deletes a post together with its tag links", async () => {
    const post = await service.createDraft(ann.id, validInput);
    await service.remove(ann.id, post.id);

    expect(
      await testDb.db.select().from(posts).where(eq(posts.id, post.id)),
    ).toHaveLength(0);
    expect(
      await testDb.db
        .select()
        .from(postTags)
        .where(eq(postTags.postId, post.id)),
    ).toHaveLength(0);
  });

  it("lists only the caller's own posts, newest first", async () => {
    const mine = await service.createDraft(bob.id, {
      ...validInput,
      title: "Bob's newest",
    });
    const list = await service.listMine(bob.id);

    expect(list.every((p) => p.authorId === bob.id)).toBe(true);
    expect(list[0].id).toBe(mine.id);
  });
});
