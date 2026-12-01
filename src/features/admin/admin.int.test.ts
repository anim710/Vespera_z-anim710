import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessions, users } from "@/db/schema";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { AdminError, createAdminService } from "./service";

let testDb: TestDatabase;
let admin: ReturnType<typeof createAdminService>;
let posts: ReturnType<typeof createPostService>;
let boss: { id: string };
let otherAdmin: { id: string };
let mod: { id: string };

async function createUser(
  name: string,
  role: "reader" | "author" | "moderator" | "admin" = "author",
) {
  const [user] = await testDb.db
    .insert(users)
    .values({
      name,
      email: `${name}@example.com`,
      username: `${name}_adm`,
      role,
    })
    .returning();
  await testDb.db.insert(sessions).values({
    userId: user.id,
    token: `token-${name}`,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  return user;
}

async function expectAdminError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(AdminError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  admin = createAdminService({ db: testDb.db });
  posts = createPostService({ db: testDb.db });
  boss = await createUser("boss", "admin");
  otherAdmin = await createUser("peer", "admin");
  mod = await createUser("mod", "moderator");
});

afterAll(async () => {
  await testDb?.stop();
});

describe("authorization", () => {
  it("refuses every admin action to non-admins, re-checking the role in the database", async () => {
    const target = await createUser("t1");
    await expectAdminError(admin.listUsers(mod.id), "FORBIDDEN");
    await expectAdminError(
      admin.setStatus(mod.id, target.id, "banned"),
      "FORBIDDEN",
    );
    await expectAdminError(
      admin.setFeatured(target.id, target.id, true),
      "FORBIDDEN",
    );
  });
});

describe("banning", () => {
  it("bans a user and ends all their sessions, then unbans them", async () => {
    const target = await createUser("spammer");

    await admin.setStatus(boss.id, target.id, "banned");
    const [banned] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.id, target.id));
    expect(banned.status).toBe("banned");
    expect(
      await testDb.db
        .select()
        .from(sessions)
        .where(eq(sessions.userId, target.id)),
    ).toHaveLength(0);

    await admin.setStatus(boss.id, target.id, "active");
    const [restored] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.id, target.id));
    expect(restored.status).toBe("active");
  });

  it("will not ban yourself or another admin", async () => {
    await expectAdminError(
      admin.setStatus(boss.id, boss.id, "banned"),
      "INVALID",
    );
    await expectAdminError(
      admin.setStatus(boss.id, otherAdmin.id, "banned"),
      "INVALID",
    );
  });

  it("lists users newest first with their status, filtered by a search term", async () => {
    const list = await admin.listUsers(boss.id, "spammer");
    expect(list).toEqual([
      expect.objectContaining({ username: "spammer_adm", status: "active" }),
    ]);
    expect((await admin.listUsers(boss.id)).length).toBeGreaterThan(3);
  });
});

describe("featuring", () => {
  it("features and unfeatures published posts only", async () => {
    const author = await createUser("writer");
    const draft = await posts.createDraft(author.id, {
      title: "Draft",
      contentMd: "x",
      tags: [],
    });
    await expectAdminError(
      admin.setFeatured(boss.id, draft.id, true),
      "INVALID",
    );

    await posts.publish(author.id, draft.id);
    await admin.setFeatured(boss.id, draft.id, true);
    expect((await posts.listFeatured()).map((p) => p.id)).toEqual([draft.id]);

    await admin.setFeatured(boss.id, draft.id, false);
    expect(await posts.listFeatured()).toEqual([]);
  });

  it("drops a post from the featured list when it is unpublished", async () => {
    const author = await createUser("writer2");
    const post = await posts.createDraft(author.id, {
      title: "P",
      contentMd: "x",
      tags: [],
    });
    await posts.publish(author.id, post.id);
    await admin.setFeatured(boss.id, post.id, true);
    await posts.unpublish(author.id, post.id);
    expect(await posts.listFeatured()).toEqual([]);
  });
});

describe("grantAdmin", () => {
  it("promotes a user by email, and reports unknown emails", async () => {
    const user = await createUser("future");
    await admin.grantAdmin("FUTURE@example.com");
    const [row] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.id, user.id));
    expect(row.role).toBe("admin");
    await expectAdminError(admin.grantAdmin("nobody@example.com"), "NOT_FOUND");
  });
});
