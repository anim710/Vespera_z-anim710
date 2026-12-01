import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { posts as postsTable, users } from "@/db/schema";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createEngagementService, EngagementError } from "./service";

let testDb: TestDatabase;
let engagement: ReturnType<typeof createEngagementService>;
let posts: ReturnType<typeof createPostService>;
let reader: { id: string; username: string };
let ann: { id: string; username: string };
let bob: { id: string; username: string };

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_f` })
    .returning({ id: users.id, username: users.username });
  return user;
}

async function publish(
  authorId: string,
  title: string,
  tags: string[] = [],
  daysAgo = 0,
) {
  const post = await posts.createDraft(authorId, {
    title,
    contentMd: "x",
    tags,
  });
  await posts.publish(authorId, post.id);
  await testDb.db
    .update(postsTable)
    .set({ publishedAt: new Date(Date.now() - daysAgo * 86_400_000) })
    .where(eq(postsTable.id, post.id));
  return post;
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  engagement = createEngagementService({ db: testDb.db });
  posts = createPostService({ db: testDb.db });
  reader = await createUser("reader");
  ann = await createUser("ann");
  bob = await createUser("bob");
});

afterAll(async () => {
  await testDb?.stop();
});

describe("following", () => {
  it("toggles following people and tags, and refuses following yourself", async () => {
    await publish(bob.id, "Tag seed", ["rust"]);
    expect(await engagement.toggleFollowUser(reader.id, ann.username)).toBe(
      true,
    );
    expect(await engagement.isFollowingUser(reader.id, ann.username)).toBe(
      true,
    );
    expect(await engagement.toggleFollowUser(reader.id, ann.username)).toBe(
      false,
    );
    expect(await engagement.isFollowingUser(reader.id, ann.username)).toBe(
      false,
    );

    expect(await engagement.toggleFollowTag(reader.id, "Rust")).toBe(true);
    expect(await engagement.isFollowingTag(reader.id, "rust")).toBe(true);

    await expect(
      engagement.toggleFollowUser(ann.id, ann.username),
    ).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(
      engagement.toggleFollowUser(reader.id, "nobody_x"),
    ).rejects.toBeInstanceOf(EngagementError);
  });

  it("builds a Following feed from followed people and tags, each post once", async () => {
    const fresh = await createUser("fresh");
    await engagement.toggleFollowUser(fresh.id, ann.username);
    await publish(ann.id, "By Ann", ["postgres"]); // matches both: shown once
    await publish(bob.id, "Bob on postgres", ["postgres"]);
    await publish(bob.id, "Bob elsewhere", ["go"]);
    // Tags exist once a post uses them; you follow them from their page.
    await engagement.toggleFollowTag(fresh.id, "postgres");
    await posts.createDraft(ann.id, {
      title: "Ann draft",
      contentMd: "x",
      tags: [],
    });

    const { posts: feed } = await posts.listFeed({ followedBy: fresh.id });
    expect(feed.map((p) => p.title).sort()).toEqual([
      "Bob on postgres",
      "By Ann",
    ]);
  });

  it("shows an empty Following feed to someone who follows nothing", async () => {
    const loner = await createUser("loner");
    expect((await posts.listFeed({ followedBy: loner.id })).posts).toEqual([]);
  });
});

describe("Top feed", () => {
  it("ranks this week's posts by reactions and leaves out older ones", async () => {
    const quiet = await publish(ann.id, "Quiet");
    const loved = await publish(ann.id, "Loved");
    const old = await publish(ann.id, "Old but loved", [], 10);
    for (const user of [reader, bob]) {
      await engagement.toggleReaction(user.id, loved.id, "like");
      await engagement.toggleReaction(user.id, old.id, "like");
    }
    await engagement.toggleReaction(reader.id, quiet.id, "fire");

    const titles = (await posts.listTop()).map((p) => p.title);
    expect(titles.indexOf("Loved")).toBeLessThan(titles.indexOf("Quiet"));
    expect(titles).not.toContain("Old but loved");
  });
});

describe("tag privacy", () => {
  it("does not reveal tags that exist only on drafts", async () => {
    await posts.createDraft(ann.id, {
      title: "Secret plans",
      contentMd: "x",
      tags: ["stealthlaunch"],
    });
    await expect(
      engagement.toggleFollowTag(reader.id, "stealthlaunch"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await engagement.isFollowingTag(reader.id, "stealthlaunch")).toBe(
      false,
    );
  });
});
