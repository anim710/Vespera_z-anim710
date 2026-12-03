import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bookmarks,
  comments,
  follows,
  posts,
  reactions,
  tagFollows,
  tags,
  users,
} from "@/db/schema";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createPostService } from "./service";

let testDb: TestDatabase;
let service: ReturnType<typeof createPostService>;
let ann: { id: string; username: string };
let bob: { id: string; username: string };

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_feed` })
    .returning({ id: users.id, username: users.username });
  return user;
}

/** Publishes a post with a fixed publish time so ordering is deterministic. */
async function published(
  authorId: string,
  title: string,
  publishedAt: string,
  tags: string[] = [],
) {
  const draft = await service.createDraft(authorId, {
    title,
    contentMd: `Body of ${title}`,
    tags,
  });
  await service.publish(authorId, draft.id);
  await testDb.db
    .update(posts)
    .set({ publishedAt: new Date(publishedAt) })
    .where(eq(posts.id, draft.id));
  return draft;
}

async function allPages(filter: { tag?: string; username?: string }) {
  const titles: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await service.listFeed({ ...filter, cursor, limit: 2 });
    titles.push(...result.posts.map((p) => p.title));
    if (!result.nextCursor) return titles;
    cursor = result.nextCursor;
  }
  throw new Error("pagination did not terminate");
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  service = createPostService({ db: testDb.db });
  ann = await createUser("ann");
  bob = await createUser("bob");

  await published(ann.id, "A1", "2026-11-01T10:00:00Z", ["javascript"]);
  await published(bob.id, "B1", "2026-11-02T10:00:00Z", ["rust"]);
  // Two posts published in the same millisecond: the id breaks the tie.
  await published(ann.id, "A2", "2026-11-03T10:00:00Z", [
    "javascript",
    "react",
  ]);
  await published(bob.id, "B2", "2026-11-03T10:00:00Z");
  await published(ann.id, "A3", "2026-11-04T10:00:00Z");
  await service.createDraft(ann.id, {
    title: "Secret draft",
    contentMd: "x",
    tags: ["javascript"],
  });
});

afterAll(async () => {
  await testDb?.stop();
});

describe("feed", () => {
  it("pages through every published post newest first, with no duplicates or gaps", async () => {
    const titles = await allPages({});
    expect(titles).toHaveLength(5);
    expect(new Set(titles).size).toBe(5);
    expect(titles[0]).toBe("A3");
    expect(titles.slice(1, 3).sort()).toEqual(["A2", "B2"]);
    expect(titles.slice(3)).toEqual(["B1", "A1"]);
    expect(titles).not.toContain("Secret draft");
  });

  it("returns no next cursor on the last page", async () => {
    const result = await service.listFeed({ limit: 10 });
    expect(result.posts).toHaveLength(5);
    expect(result.nextCursor).toBeNull();
  });

  it("filters by tag, normalizing the tag from the URL", async () => {
    expect(await allPages({ tag: "JavaScript" })).toEqual(["A2", "A1"]);
    expect(await allPages({ tag: "no-such-tag" })).toEqual([]);
  });

  it("filters by author username", async () => {
    expect(await allPages({ username: bob.username })).toEqual(["B2", "B1"]);
  });

  it("attaches each post's tags and author in the page", async () => {
    const { posts: page } = await service.listFeed({ tag: "react" });
    expect(page).toEqual([
      expect.objectContaining({
        title: "A2",
        tags: ["javascript", "react"],
        author: expect.objectContaining({
          username: ann.username,
          name: "ann",
        }),
      }),
    ]);
  });

  it("treats a tampered cursor as the first page", async () => {
    const result = await service.listFeed({ cursor: "garbage", limit: 1 });
    expect(result.posts.map((p) => p.title)).toEqual(["A3"]);
  });

  it("looks up a public author profile by username", async () => {
    expect(await service.getAuthor(ann.username)).toMatchObject({
      username: ann.username,
      name: "ann",
    });
    expect(await service.getAuthor("nobody_here")).toBeNull();
  });
});

describe("sitemap entries", () => {
  it("lists every published post once with its URL parts, never drafts", async () => {
    const entries = await service.listSitemapEntries();
    expect(entries).toHaveLength(5);
    expect(entries.every((e) => e.username && e.slug && e.updatedAt)).toBe(
      true,
    );
    expect(entries.map((e) => e.slug)).not.toContainEqual(
      expect.stringMatching(/^secret-draft/),
    );
  });
});

describe("search", () => {
  it("finds published posts by full text, never drafts", async () => {
    const result = await service.search("A3");
    expect(result.posts.map((p) => p.title)).toEqual(["A3"]);
    expect((await service.search("secret draft")).posts).toEqual([]);
  });

  it("attaches tags and author to post results", async () => {
    const [hit] = (await service.search("A2")).posts;
    expect(hit).toMatchObject({
      tags: ["javascript", "react"],
      author: expect.objectContaining({ username: ann.username }),
    });
  });

  it("matches tags by prefix and people by username or name", async () => {
    const result = await service.search("Java");
    expect(result.tags).toEqual(["javascript"]);
    expect((await service.search("bo")).people.map((p) => p.username)).toEqual([
      bob.username,
    ]);
  });

  it("treats LIKE wildcards literally and survives malformed search syntax", async () => {
    expect((await service.search("%")).people).toEqual([]);
    expect((await service.search("_")).tags).toEqual([]);
    await expect(service.search('"unbalanced ( OR -')).resolves.toBeDefined();
  });

  it("returns nothing for a blank query", async () => {
    expect(await service.search("   ")).toEqual({
      posts: [],
      tags: [],
      people: [],
    });
  });
});

describe("search privacy", () => {
  it("never reveals tags that exist only on drafts", async () => {
    await service.createDraft(ann.id, {
      title: "Unannounced",
      contentMd: "x",
      tags: ["secretproject"],
    });
    expect((await service.search("secret")).tags).toEqual([]);
  });
});

describe("sections", () => {
  it("files new posts under Article unless another section is picked", async () => {
    const plain = await service.createDraft(ann.id, {
      title: "Plain",
      contentMd: "x",
    });
    const show = await service.createDraft(ann.id, {
      title: "Show",
      contentMd: "x",
      section: "podcast",
    });
    expect(plain.section).toBe("article");
    expect(show.section).toBe("podcast");
  });

  it("rejects a section that doesn't exist", async () => {
    await expect(
      service.createDraft(ann.id, {
        title: "Bad",
        contentMd: "x",
        section: "gossip",
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
  });

  it("keeps the section when an edit doesn't mention it", async () => {
    const post = await service.createDraft(ann.id, {
      title: "Talk",
      contentMd: "x",
      section: "tech-talk",
    });
    const edited = await service.update(ann.id, post.id, {
      title: "Talk, edited",
      contentMd: "y",
    });
    expect(edited.section).toBe("tech-talk");
  });

  it("lists only live posts from the requested section", async () => {
    const news = await service.createDraft(bob.id, {
      title: "Section news",
      contentMd: "x",
      section: "daily-news",
    });
    await service.publish(bob.id, news.id);
    await service.createDraft(bob.id, {
      title: "Unpublished news",
      contentMd: "x",
      section: "daily-news",
    });

    const { posts } = await service.listFeed({ section: "daily-news" });
    expect(posts.map((p) => p.title)).toEqual(["Section news"]);
    expect(posts[0].section).toBe("daily-news");
  });
});

describe("card stats", () => {
  it("counts reactions and live comments, and marks the viewer's saves", async () => {
    const post = await service.createDraft(ann.id, {
      title: "Popular",
      contentMd: "x",
      section: "video",
    });
    await service.publish(ann.id, post.id);
    const db = testDb.db;
    await db.insert(reactions).values([
      { postId: post.id, userId: bob.id, type: "like" },
      { postId: post.id, userId: bob.id, type: "fire" },
      { postId: post.id, userId: ann.id, type: "like" },
    ]);
    await db.insert(comments).values([
      { postId: post.id, authorId: bob.id, body: "Nice" },
      {
        postId: post.id,
        authorId: bob.id,
        body: "Gone",
        deletedAt: new Date(),
      },
    ]);
    await db.insert(bookmarks).values({ postId: post.id, userId: bob.id });

    const asBob = await service.listFeed({
      section: "video",
      viewerId: bob.id,
    });
    expect(asBob.posts[0]).toMatchObject({
      title: "Popular",
      reactionCount: 3,
      commentCount: 1,
      saved: true,
    });

    const asAnn = await service.listFeed({
      section: "video",
      viewerId: ann.id,
    });
    expect(asAnn.posts[0].saved).toBe(false);
    const anonymous = await service.listFeed({ section: "video" });
    expect(anonymous.posts[0].saved).toBe(false);
  });
});

describe("discover (home sidebars)", () => {
  it("ranks tags by recent live posts and never shows draft-only tags", async () => {
    for (const title of ["T1", "T2"]) {
      const post = await service.createDraft(bob.id, {
        title,
        contentMd: "x",
        tags: ["sidebarhot"],
      });
      await service.publish(bob.id, post.id);
    }
    const once = await service.createDraft(bob.id, {
      title: "T3",
      contentMd: "x",
      tags: ["sidebarwarm"],
    });
    await service.publish(bob.id, once.id);
    await service.createDraft(bob.id, {
      title: "Hidden",
      contentMd: "x",
      tags: ["sidebarsecret"],
    });

    const { popularTags } = await service.discover();
    const names = popularTags.map((t) => t.name);
    expect(names.indexOf("sidebarhot")).toBeLessThan(
      names.indexOf("sidebarwarm"),
    );
    expect(names).toContain("sidebarwarm");
    expect(names).not.toContain("sidebarsecret");
  });

  it("suggests active writers the viewer doesn't already follow", async () => {
    const [carol, dave] = await Promise.all([
      createUser("carol"),
      createUser("dave"),
    ]);
    for (const author of [carol, dave]) {
      const post = await service.createDraft(author.id, {
        title: `By ${author.username}`,
        contentMd: "x",
      });
      await service.publish(author.id, post.id);
    }
    await testDb.db
      .insert(follows)
      .values({ followerId: ann.id, followeeId: carol.id });
    await testDb.db
      .update(users)
      .set({ status: "banned" })
      .where(eq(users.id, dave.id));

    const usernames = (await service.discover(ann.id)).suggestedAuthors.map(
      (a) => a.username,
    );
    expect(usernames).not.toContain(ann.username);
    expect(usernames).not.toContain(carol.username);
    expect(usernames).not.toContain(dave.username);
    expect(usernames).toContain(bob.username);
  });

  it("lists the viewer's followed tags and trending posts", async () => {
    const [tag] = await testDb.db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.name, "sidebarhot"));
    await testDb.db
      .insert(tagFollows)
      .values({ userId: ann.id, tagId: tag.id });

    const asAnn = await service.discover(ann.id);
    expect(asAnn.followedTags).toEqual(["sidebarhot"]);
    expect(asAnn.trending.length).toBeGreaterThan(0);
    expect(asAnn.trending[0]).toHaveProperty("author.username");

    expect((await service.discover()).followedTags).toEqual([]);
  });
});
