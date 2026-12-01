import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { comments, posts, reports, users } from "@/db/schema";
import { type Executor, isLive } from "@/features/posts/repository";

export { softDeleteComment } from "@/features/comments/repository";

export type ReportTarget = { postId: string } | { commentId: string };

/** Author of a post that readers can see right now, or null. */
export async function findLivePostAuthor(db: Executor, postId: string) {
  const [row] = await db
    .select({ authorId: posts.authorId })
    .from(posts)
    .where(and(eq(posts.id, postId), isLive()));
  return row?.authorId ?? null;
}

/** Author of a visible comment on a live post, or null. */
export async function findLiveCommentAuthor(db: Executor, commentId: string) {
  const [row] = await db
    .select({ authorId: comments.authorId })
    .from(comments)
    .innerJoin(posts, eq(posts.id, comments.postId))
    .where(
      and(eq(comments.id, commentId), isNull(comments.deletedAt), isLive()),
    );
  return row?.authorId ?? null;
}

export async function insertReport(
  db: Executor,
  values: typeof reports.$inferInsert,
) {
  // A repeat report from the same person is quietly ignored.
  await db.insert(reports).values(values).onConflictDoNothing();
}

export async function findUserRoleStatus(db: Executor, userId: string) {
  const [row] = await db
    .select({ role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

/** Oldest open reports first, with enough context to decide without clicking through. */
export function listOpenReports(db: Executor, limit: number) {
  return (
    db
      .select({
        id: reports.id,
        reason: reports.reason,
        details: reports.details,
        createdAt: reports.createdAt,
        postId: reports.postId,
        commentId: reports.commentId,
        postTitle: posts.title,
        postSlug: posts.slug,
        postAuthorUsername: users.username,
        commentBody: comments.body,
      })
      .from(reports)
      .leftJoin(comments, eq(comments.id, reports.commentId))
      // A comment report shows the post it sits on.
      .leftJoin(
        posts,
        sql`${posts.id} = coalesce(${reports.postId}, ${comments.postId})`,
      )
      .leftJoin(users, eq(users.id, posts.authorId))
      .where(eq(reports.status, "open"))
      .orderBy(asc(reports.createdAt), asc(reports.id))
      .limit(limit)
  );
}

export async function findOpenReport(db: Executor, reportId: string) {
  const [row] = await db
    .select({ postId: reports.postId, commentId: reports.commentId })
    .from(reports)
    .where(and(eq(reports.id, reportId), eq(reports.status, "open")));
  return row ?? null;
}

export async function archivePost(db: Executor, postId: string) {
  await db
    .update(posts)
    .set({ status: "archived" })
    .where(eq(posts.id, postId));
}

/** One decision closes every open report about the same post or comment. */
export async function closeReportsFor(
  db: Executor,
  target: ReportTarget,
  status: "removed" | "dismissed",
  moderatorId: string,
) {
  const sameTarget =
    "postId" in target
      ? eq(reports.postId, target.postId)
      : eq(reports.commentId, target.commentId);
  await db
    .update(reports)
    .set({ status, resolvedBy: moderatorId, resolvedAt: sql`now()` })
    .where(and(sameTarget, eq(reports.status, "open")));
}
