import { and, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { notifications, posts, users } from "@/db/schema";
import { type Executor, isLive } from "@/features/posts/repository";

type NewNotification = typeof notifications.$inferInsert;

/** Records one notification; skips self-actions and repeats (unique indexes). */
export async function notify(db: Executor, values: NewNotification) {
  if (values.userId === values.actorId) return;
  await db.insert(notifications).values(values).onConflictDoNothing();
}

export async function findPostAuthorId(db: Executor, postId: string) {
  const [row] = await db
    .select({ authorId: posts.authorId })
    .from(posts)
    .where(eq(posts.id, postId));
  return row?.authorId ?? null;
}

const actor = alias(users, "actor");
const postAuthor = alias(users, "post_author");

export function listNotifications(db: Executor, userId: string, limit: number) {
  return (
    db
      .select({
        id: notifications.id,
        type: notifications.type,
        createdAt: notifications.createdAt,
        read: sql<boolean>`${notifications.readAt} is not null`,
        actorName: actor.name,
        actorUsername: actor.username,
        postTitle: posts.title,
        postSlug: posts.slug,
        postAuthorUsername: postAuthor.username,
      })
      .from(notifications)
      .innerJoin(actor, eq(actor.id, notifications.actorId))
      // Only posts the recipient may see: live ones, or their own drafts.
      .leftJoin(
        posts,
        and(
          eq(posts.id, notifications.postId),
          or(isLive(), eq(posts.authorId, notifications.userId)),
        ),
      )
      .leftJoin(postAuthor, eq(postAuthor.id, posts.authorId))
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(limit)
  );
}

export async function countUnread(db: Executor, userId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row?.n ?? 0;
}

export async function markAllRead(db: Executor, userId: string) {
  await db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
