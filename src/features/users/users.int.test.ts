import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accounts, posts, sessions, users } from "@/db/schema";
import { createPostService } from "@/features/posts/service";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createUserService, UserError } from "./service";

let testDb: TestDatabase;
let service: ReturnType<typeof createUserService>;
let postService: ReturnType<typeof createPostService>;

async function createUser(name: string) {
  const [user] = await testDb.db
    .insert(users)
    .values({ name, email: `${name}@example.com`, username: `${name}_u` })
    .returning();
  // Sensitive rows that must never appear in an export.
  await testDb.db.insert(accounts).values({
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password: "$argon2id$v=19$m=19456,t=2,p=1$fakehash",
    accessToken: "secret-access-token",
  });
  await testDb.db.insert(sessions).values({
    userId: user.id,
    token: `session-token-${name}`,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  return user;
}

async function expectUserError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(UserError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  service = createUserService({ db: testDb.db });
  postService = createPostService({ db: testDb.db });
});

afterAll(async () => {
  await testDb?.stop();
});

describe("profile", () => {
  it("saves trimmed fields and turns empty optional fields into null", async () => {
    const user = await createUser("pat");
    await service.updateProfile(user.id, {
      name: "  Pat Lee ",
      bio: " Writes about Postgres. ",
      website: "https://pat.dev",
    });
    expect(await service.getProfile(user.id)).toMatchObject({
      name: "Pat Lee",
      bio: "Writes about Postgres.",
      website: "https://pat.dev",
    });

    await service.updateProfile(user.id, { name: "Pat", bio: "", website: "" });
    expect(await service.getProfile(user.id)).toMatchObject({
      bio: null,
      website: null,
    });
  });

  it.each([
    [
      "javascript: website",
      { name: "X", bio: "", website: "javascript:alert(1)" },
    ],
    ["data: website", { name: "X", bio: "", website: "data:text/html,hi" }],
    ["overlong bio", { name: "X", bio: "b".repeat(301), website: "" }],
    ["empty name", { name: "  ", bio: "", website: "" }],
    ["smuggled role", { name: "X", bio: "", website: "", role: "admin" }],
  ])("rejects %s", async (_, input) => {
    const user = await createUser(
      `rej${Math.random().toString(36).slice(2, 7)}`,
    );
    await expectUserError(service.updateProfile(user.id, input), "INVALID");
    const [row] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.id, user.id));
    expect(row.role).toBe("author");
  });
});

describe("data export", () => {
  it("contains the user's profile and own posts, never secrets or others' posts", async () => {
    const me = await createUser("exp");
    const other = await createUser("oth");
    await postService.createDraft(me.id, {
      title: "Mine",
      contentMd: "My words",
      tags: ["rust"],
    });
    await postService.createDraft(other.id, {
      title: "Theirs",
      contentMd: "x",
      tags: [],
    });

    const data = await service.exportData(me.id);

    expect(data.user).toMatchObject({
      email: "exp@example.com",
      username: "exp_u",
    });
    expect(data.posts).toEqual([
      expect.objectContaining({
        title: "Mine",
        contentMd: "My words",
        tags: ["rust"],
      }),
    ]);
    const json = JSON.stringify(data);
    for (const secret of [
      "argon2",
      "secret-access-token",
      "session-token",
      "Theirs",
    ]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe("account deletion", () => {
  it("does nothing unless the typed confirmation matches the username", async () => {
    const user = await createUser("keep");
    await expectUserError(service.deleteAccount(user.id, "wrong"), "INVALID");
    expect(await service.getProfile(user.id)).not.toBeNull();
  });

  it("removes the user with their posts, sessions and accounts, and nobody else's", async () => {
    const user = await createUser("gone");
    const bystander = await createUser("stay");
    await postService.createDraft(user.id, {
      title: "Bye",
      contentMd: "x",
      tags: [],
    });
    const kept = await postService.createDraft(bystander.id, {
      title: "Still here",
      contentMd: "x",
      tags: [],
    });

    await service.deleteAccount(user.id, "gone_u");

    const db = testDb.db;
    expect(
      await db.select().from(users).where(eq(users.id, user.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(posts).where(eq(posts.authorId, user.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(sessions).where(eq(sessions.userId, user.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(accounts).where(eq(accounts.userId, user.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(posts).where(eq(posts.id, kept.id)),
    ).toHaveLength(1);
  });
});

describe("avatar", () => {
  it("stores a server-built URL for the user's own upload and refuses anyone else's", async () => {
    const user = await createUser("avatarist");
    const other = await createUser("someoneelse");

    await expectUserError(
      service.setAvatar(user.id, `vespara/avatars/${other.id}/stolen`, "demo"),
      "INVALID",
    );
    await expectUserError(
      service.setAvatar(user.id, "https://evil.example/x.png", "demo"),
      "INVALID",
    );

    await service.setAvatar(
      user.id,
      `vespara/avatars/${user.id}/abc123`,
      "demo",
    );
    const [row] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.id, user.id));
    expect(row.image).toBe(
      `https://res.cloudinary.com/demo/image/upload/c_fill,g_face,w_256,h_256,f_auto,q_auto/vespara/avatars/${user.id}/abc123`,
    );
  });
});
