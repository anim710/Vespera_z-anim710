import { desc, eq, ilike, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { posts, sessions, users } from "@/db/schema";
import type { Executor } from "@/features/posts/repository";
import { escapeLike } from "@/lib/like";

export const ADMIN_USER_LIST_LIMIT = 100;

export async function findUserRoleStatus(db: Executor, userId: string) {
  const [row] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

// shortcut: newest 100 only (plus search); add cursor paging when users exceed that.
export async function listUsers(db: Executor, search?: string) {
  const pattern = search ? `${escapeLike(search)}%` : null;
  return db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(
      pattern
        ? or(ilike(users.username, pattern), ilike(users.email, pattern))
        : undefined,
    )
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(ADMIN_USER_LIST_LIMIT);
}

/** Status change and session removal succeed or fail together. */
export async function setUserStatus(
  db: PostgresJsDatabase,
  userId: string,
  status: "active" | "banned",
) {
  await db.transaction(async (tx) => {
    await tx.update(users).set({ status }).where(eq(users.id, userId));
    if (status === "banned") {
      await tx.delete(sessions).where(eq(sessions.userId, userId));
    }
  });
}

export async function findPostStatus(db: Executor, postId: string) {
  const [row] = await db
    .select({ id: posts.id, status: posts.status })
    .from(posts)
    .where(eq(posts.id, postId));
  return row ?? null;
}

export async function setPostFeatured(
  db: Executor,
  postId: string,
  featuredAt: Date | null,
) {
  await db.update(posts).set({ featuredAt }).where(eq(posts.id, postId));
}

export async function setRoleAdminByEmail(db: Executor, email: string) {
  const rows = await db
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.email, email))
    .returning({ id: users.id });
  return rows.length > 0;
}
