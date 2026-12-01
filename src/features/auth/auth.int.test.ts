import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accounts, users } from "@/db/schema";
import type { EmailMessage } from "@/lib/email";
import { parseEnv } from "@/lib/env";
import { startTestDatabase, type TestDatabase } from "@/test/db";
import { createAuth } from "./auth";

const PASSWORD = "correct horse battery staple";

let testDb: TestDatabase;
let db: PostgresJsDatabase;
let auth: ReturnType<typeof createAuth>;
const outbox: EmailMessage[] = [];

function lastLinkTo(email: string): URL {
  const message = outbox.findLast((m) => m.to === email);
  const link = message?.text.match(/https?:\/\/\S+/)?.[0];
  if (!link) throw new Error(`no email with a link sent to ${email}`);
  return new URL(link);
}

beforeAll(async () => {
  testDb = await startTestDatabase();
  db = testDb.db;
  const env = parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: testDb.url,
    BETTER_AUTH_SECRET: "test-secret-".padEnd(32, "x"),
    BETTER_AUTH_URL: "http://localhost:3000",
  });
  auth = createAuth({
    db,
    env,
    sendEmail: async (message) => {
      outbox.push(message);
    },
  });
}, 120_000);

afterAll(async () => {
  await testDb?.stop();
});

describe("email + password auth", () => {
  it("creates a user with safe defaults and an Argon2id password hash", async () => {
    await auth.api.signUpEmail({
      body: { name: "Ann Lee", email: "Ann@Example.com", password: PASSWORD },
    });

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, "ann@example.com"));
    expect(user).toMatchObject({
      emailVerified: false,
      role: "author",
      status: "active",
    });
    expect(user.username).toMatch(/^ann_lee_[0-9a-f]{6}$/);
    expect(user.id).toMatch(/^[0-9a-f-]{14}7/);

    const [account] = await db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, user.id));
    expect(account.password).toMatch(/^\$argon2id\$/);
  });

  it("blocks sign-in until the email is verified, then allows it", async () => {
    const credentials = { email: "ann@example.com", password: PASSWORD };
    await expect(auth.api.signInEmail({ body: credentials })).rejects.toThrow(
      /verif/i,
    );

    const token = lastLinkTo("ann@example.com").searchParams.get("token");
    expect(token).toBeTruthy();
    await auth.api.verifyEmail({ query: { token: token! } });

    const session = await auth.api.signInEmail({ body: credentials });
    expect(session.token).toBeTruthy();
  });

  it("rejects a wrong password", async () => {
    await expect(
      auth.api.signInEmail({
        body: { email: "ann@example.com", password: "wrong password!!" },
      }),
    ).rejects.toThrow();
  });

  it("does not let a sign-up choose its own role or status", async () => {
    await auth.api
      .signUpEmail({
        body: {
          name: "Mallory",
          email: "mallory@example.com",
          password: PASSWORD,
          // @ts-expect-error role is server-controlled, not a sign-up input
          role: "admin",
          status: "active",
        },
      })
      .catch(() => undefined); // rejecting the request outright is also fine

    const [mallory] = await db
      .select()
      .from(users)
      .where(eq(users.email, "mallory@example.com"));
    expect(mallory?.role ?? "not created").not.toBe("admin");
  });
});

describe("banned accounts", () => {
  it("cannot sign in, even with the right password", async () => {
    await db
      .update(users)
      .set({ status: "banned" })
      .where(eq(users.email, "ann@example.com"));

    await expect(
      auth.api.signInEmail({
        body: { email: "ann@example.com", password: PASSWORD },
      }),
    ).rejects.toThrow(/suspended/i);

    await db
      .update(users)
      .set({ status: "active" })
      .where(eq(users.email, "ann@example.com"));
  });
});
