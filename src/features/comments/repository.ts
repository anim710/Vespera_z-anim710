import { and, asc, eq, isNull, type SQL } from "drizzle-orm";
import { comments, posts, users } from "@/db/schema";
import type { Executor } from "@/features/posts/repository";

export async function findPostStatus(db: Executor, postId: string) {
  const [row] = await db
    .select({ status: posts.status })
    .from(posts)
    .where(eq(posts.id, postId));
  return row?.status ?? null;
}

export async function findLiveComment(db: Executor, commentId: string) {
  const [row] = await db
    .select({
      id: comments.id,
      postId: comments.postId,
      authorId: comments.authorId,
    })
    .from(comments)
    .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)));
  return row ?? null;
}

export async function insertComment(
  db: Executor,
  values: typeof comments.$inferInsert,
) {
  const [row] = await db.insert(comments).values(values).returning();
  return row;
}

/** `scope` narrows who may change it (e.g. only the author); null if nothing matched. */
async function updateLiveComment(
  db: Executor,
  commentId: string,
  changes: Partial<typeof comments.$inferInsert>,
  scope?: SQL,
) {
  const [row] = await db
    .update(comments)
    .set(changes)
    .where(and(eq(comments.id, commentId), isNull(comments.deletedAt), scope))
    .returning({ id: comments.id });
  return row ?? null;
}

export function updateOwnComment(
  db: Executor,
  commentId: string,
  authorId: string,
  body: string,
) {
  return updateLiveComment(
    db,
    commentId,
    { body },
    eq(comments.authorId, authorId),
  );
}

export function softDeleteComment(db: Executor, commentId: string) {
  // The text is erased, not just hidden.
  return updateLiveComment(db, commentId, { body: "", deletedAt: new Date() });
}

export async function listCommentRows(db: Executor, postId: string) {
  return db
    .select({
      id: comments.id,
      parentId: comments.parentId,
      body: comments.body,
      deletedAt: comments.deletedAt,
      createdAt: comments.createdAt,
      author: { username: users.username, name: users.name },
    })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.postId, postId))
    .orderBy(asc(comments.createdAt), asc(comments.id));
}

export async function findUserRole(db: Executor, userId: string) {
  const [row] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId));
  return row?.role ?? null;
}
