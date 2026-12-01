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

describe("revision history", () => {
  const edit = (title: string, contentMd: string) => ({
    title,
    contentMd,
    tags: [],
  });

  it("keeps the previous version on each real change, newest first", async () => {
    const post = await service.createDraft(ann.id, edit("v1", "first"));
    await service.update(ann.id, post.id, edit("v2", "second"));
    await service.update(ann.id, post.id, edit("v2", "second")); // no change: no revision
    await service.update(ann.id, post.id, edit("v3", "third"));

    const revisions = await service.listRevisions(ann.id, post.id);
    expect(revisions.map((r) => r.title)).toEqual(["v2", "v1"]);
  });

  it("restores a revision and keeps the version it replaced", async () => {
    const post = await service.createDraft(ann.id, edit("Draft A", "alpha"));
    await service.update(ann.id, post.id, edit("Draft B", "beta"));
    const [old] = await service.listRevisions(ann.id, post.id);

    const restored = await service.restoreRevision(ann.id, post.id, old.id);
    expect(restored).toMatchObject({ title: "Draft A", contentMd: "alpha" });
    expect((await service.listRevisions(ann.id, post.id))[0]).toMatchObject({
      title: "Draft B",
    });
  });

  it("hides another author's revisions", async () => {
    const post = await service.createDraft(ann.id, edit("Mine", "x"));
    await service.update(ann.id, post.id, edit("Mine 2", "y"));
    const [rev] = await service.listRevisions(ann.id, post.id);
    await expectPostError(service.listRevisions(bob.id, post.id), "NOT_FOUND");
    await expectPostError(
      service.restoreRevision(bob.id, post.id, rev.id),
      "NOT_FOUND",
    );
  });

  it("keeps only the newest 20 revisions", async () => {
    const post = await service.createDraft(ann.id, edit("t0", "c0"));
    for (let i = 1; i <= 23; i++) {
      await service.update(ann.id, post.id, edit(`t${i}`, `c${i}`));
    }
    const revisions = await service.listRevisions(ann.id, post.id);
    expect(revisions).toHaveLength(20);
    expect(revisions[0].title).toBe("t22");
  });
});

describe("scheduled publishing", () => {
  it("hides a scheduled post everywhere until its time, then shows it", async () => {
    const title = `Scheduled zebra ${Date.now()}`;
    const post = await service.createDraft(ann.id, {
      title,
      contentMd: "soon",
      tags: [],
    });
    const at = new Date(Date.now() + 3_600_000);

    const scheduled = await service.publish(ann.id, post.id, at);
    expect(scheduled.publishedAt).toEqual(at);

    expect(await service.getPublished(ann.username, post.slug)).toBeNull();
    expect((await service.listFeed({})).posts.map((p) => p.id)).not.toContain(
      post.id,
    );
    expect((await service.search("zebra")).posts).toEqual([]);
    expect(
      (await service.listSitemapEntries()).map((e) => e.slug),
    ).not.toContain(post.slug);

    // Time passes.
    await testDb.db
      .update(posts)
      .set({ publishedAt: new Date(Date.now() - 1000) })
      .where(eq(posts.id, post.id));
    expect(await service.getPublished(ann.username, post.slug)).not.toBeNull();
    expect((await service.search("zebra")).posts.map((p) => p.id)).toEqual([
      post.id,
    ]);
  });

  it("refuses a schedule in the past", async () => {
    const post = await service.createDraft(ann.id, {
      title: "Late",
      contentMd: "x",
      tags: [],
    });
    await expectPostError(
      service.publish(ann.id, post.id, new Date(Date.now() - 60_000)),
      "INVALID",
    );
  });
});

describe("series", () => {
  const part = (title: string, seriesName: string) => ({
    title,
    contentMd: "x",
    tags: [],
    series: seriesName,
  });

  it("groups posts by series name and lists only live parts in writing order", async () => {
    const p1 = await service.createDraft(
      ann.id,
      part("Rust 1", "Learning Rust"),
    );
    const p2 = await service.createDraft(
      ann.id,
      part("Rust 2", "learning rust"),
    );
    const p3 = await service.createDraft(
      ann.id,
      part("Rust 3", "Learning Rust"),
    );
    await service.publish(ann.id, p1.id);
    await service.publish(ann.id, p2.id); // p3 stays a draft

    const page = await service.getPublished(ann.username, p2.slug);
    expect(page?.series).toEqual({
      title: "Learning Rust",
      parts: [
        { title: "Rust 1", slug: p1.slug, current: false },
        { title: "Rust 2", slug: p2.slug, current: true },
      ],
    });
    expect(p3.seriesId).toBe(p1.seriesId);
  });

  it("keeps each author's series separate and detaches on an empty name", async () => {
    const mine = await service.createDraft(ann.id, part("A", "Shared name"));
    const theirs = await service.createDraft(bob.id, part("B", "Shared name"));
    expect(mine.seriesId).not.toBe(theirs.seriesId);

    const detached = await service.update(ann.id, mine.id, part("A", ""));
    expect(detached.seriesId).toBeNull();
  });

  it("rejects overly long series names", async () => {
    await expectPostError(
      service.createDraft(ann.id, part("Long", "s".repeat(101))),
      "INVALID",
    );
  });
});

describe("series and revisions", () => {
  it("keeps a post in its series when an old revision is restored", async () => {
    const post = await service.createDraft(ann.id, {
      title: "Ep 1",
      contentMd: "one",
      tags: [],
      series: "Podcast notes",
    });
    await service.update(ann.id, post.id, {
      title: "Ep 1 (edited)",
      contentMd: "one!",
      tags: [],
      series: "Podcast notes",
    });
    const [rev] = await service.listRevisions(ann.id, post.id);
    const restored = await service.restoreRevision(ann.id, post.id, rev.id);
    expect(restored.seriesId).toBe(post.seriesId);
  });
});

describe("images", () => {
  let images: ReturnType<typeof createPostService>;
  beforeAll(() => {
    images = createPostService({ db: testDb.db, cloudName: "demo" });
  });

  it("sets, keeps and removes a cover from the author's own folder only", async () => {
    const own = `vespara/posts/${ann.id}/cover1`;
    const post = await images.createDraft(ann.id, {
      ...validInput,
      coverImageId: own,
    });
    expect((await images.getForEdit(ann.id, post.id)).coverUrl).toBe(
      `https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_1200,h_630,f_auto,q_auto/${own}`,
    );

    // Absent leaves the cover alone (e.g. restoring a revision).
    await images.update(ann.id, post.id, { ...validInput, title: "Edited" });
    expect((await images.getForEdit(ann.id, post.id)).coverImageId).toBe(own);

    for (const stolen of [
      `vespara/posts/${bob.id}/theirs`,
      `vespara/avatars/${ann.id}/face`,
      "https://evil.example/x.png",
    ]) {
      await expectPostError(
        images.update(ann.id, post.id, { ...validInput, coverImageId: stolen }),
        "INVALID",
      );
    }

    await images.update(ann.id, post.id, { ...validInput, coverImageId: "" });
    const removed = await images.getForEdit(ann.id, post.id);
    expect(removed.coverImageId).toBeNull();
    expect(removed.coverUrl).toBeNull();
  });

  it("keeps in-post images from our cloud and drops outside ones", async () => {
    const ours = `https://res.cloudinary.com/demo/image/upload/c_limit,w_1600,f_auto,q_auto/vespara/posts/${ann.id}/a`;
    const post = await images.createDraft(ann.id, {
      ...validInput,
      contentMd: `![ours](${ours})\n\n![pixel](https://tracker.example/p.gif)`,
    });
    expect(post.contentHtml).toContain(ours);
    expect(post.contentHtml).not.toContain("tracker.example");
  });
});
