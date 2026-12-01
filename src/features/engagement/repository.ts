import { and, count, desc, eq } from "drizzle-orm";
import {
  bookmarks,
  follows,
  postTags,
  posts,
  reactions,
  tagFollows,
  tags,
  users,
} from "@/db/schema";
import type { Executor } from "@/features/posts/repository";

type ReactionType = (typeof reactions.$inferSelect)["type"];

export async function isPublished(db: Executor, postId: string) {
  const [row] = await db
    .select({ status: posts.status })
    .from(posts)
    .where(eq(posts.id, postId));
  return row?.status === "published";
}

/** Adds the row, or removes it if it was already there. Returns the new state. */
export async function toggleReactionRow(
  db: Executor,
  values: { postId: string; userId: string; type: ReactionType },
) {
  const added = await db
    .insert(reactions)
    .values(values)
    .onConflictDoNothing()
    .returning({ type: reactions.type });
  if (added.length > 0) return true;
  await db
    .delete(reactions)
    .where(
      and(
        eq(reactions.postId, values.postId),
        eq(reactions.userId, values.userId),
        eq(reactions.type, values.type),
      ),
    );
  return false;
}

export async function toggleBookmarkRow(
  db: Executor,
  values: { postId: string; userId: string },
) {
  const added = await db
    .insert(bookmarks)
    .values(values)
    .onConflictDoNothing()
    .returning({ postId: bookmarks.postId });
  if (added.length > 0) return true;
  await db
    .delete(bookmarks)
    .where(
      and(
        eq(bookmarks.postId, values.postId),
        eq(bookmarks.userId, values.userId),
      ),
    );
  return false;
}

export async function countReactions(db: Executor, postId: string) {
  return db
    .select({ type: reactions.type, total: count() })
    .from(reactions)
    .where(eq(reactions.postId, postId))
    .groupBy(reactions.type);
}

export async function findOwnReactions(
  db: Executor,
  postId: string,
  userId: string,
) {
  const rows = await db
    .select({ type: reactions.type })
    .from(reactions)
    .where(and(eq(reactions.postId, postId), eq(reactions.userId, userId)));
  return rows.map((r) => r.type).sort();
}

export async function hasBookmark(
  db: Executor,
  postId: string,
  userId: string,
) {
  const rows = await db
    .select({ postId: bookmarks.postId })
    .from(bookmarks)
    .where(and(eq(bookmarks.postId, postId), eq(bookmarks.userId, userId)));
  return rows.length > 0;
}

// shortcut: newest 100 bookmarks only; add cursor paging if reading lists grow past that.
export async function listBookmarkedPosts(db: Executor, userId: string) {
  return db
    .select({
      id: posts.id,
      title: posts.title,
      slug: posts.slug,
      excerpt: posts.excerpt,
      readingMinutes: posts.readingMinutes,
      publishedAt: posts.publishedAt,
      author: { username: users.username, name: users.name },
    })
    .from(bookmarks)
    .innerJoin(posts, eq(posts.id, bookmarks.postId))
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(eq(bookmarks.userId, userId), eq(posts.status, "published")))
    .orderBy(desc(bookmarks.createdAt))
    .limit(100);
}

export async function findActiveUserId(db: Executor, username: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, username), eq(users.status, "active")));
  return row?.id ?? null;
}

/** Only tags on a published post exist publicly; draft-only tags stay private. */
export async function findTagId(db: Executor, name: string) {
  const [row] = await db
    .select({ id: tags.id })
    .from(tags)
    .innerJoin(postTags, eq(postTags.tagId, tags.id))
    .innerJoin(posts, eq(posts.id, postTags.postId))
    .where(and(eq(tags.name, name), eq(posts.status, "published")))
    .limit(1);
  return row?.id ?? null;
}

export async function toggleFollowRow(
  db: Executor,
  values: { followerId: string; followeeId: string },
) {
  const added = await db
    .insert(follows)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: follows.followeeId });
  if (added.length > 0) return true;
  await db
    .delete(follows)
    .where(
      and(
        eq(follows.followerId, values.followerId),
        eq(follows.followeeId, values.followeeId),
      ),
    );
  return false;
}

export async function toggleTagFollowRow(
  db: Executor,
  values: { userId: string; tagId: string },
) {
  const added = await db
    .insert(tagFollows)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: tagFollows.tagId });
  if (added.length > 0) return true;
  await db
    .delete(tagFollows)
    .where(
      and(
        eq(tagFollows.userId, values.userId),
        eq(tagFollows.tagId, values.tagId),
      ),
    );
  return false;
}

export async function isFollowing(
  db: Executor,
  followerId: string,
  followeeId: string,
) {
  const rows = await db
    .select({ id: follows.followeeId })
    .from(follows)
    .where(
      and(
        eq(follows.followerId, followerId),
        eq(follows.followeeId, followeeId),
      ),
    );
  return rows.length > 0;
}

export async function isFollowingTagId(
  db: Executor,
  userId: string,
  tagId: string,
) {
  const rows = await db
    .select({ id: tagFollows.tagId })
    .from(tagFollows)
    .where(and(eq(tagFollows.userId, userId), eq(tagFollows.tagId, tagId)));
  return rows.length > 0;
}
