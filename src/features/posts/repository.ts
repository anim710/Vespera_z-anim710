import {
  and,
  asc,
  desc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  like,
  lte,
  ne,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  bookmarks,
  comments,
  follows,
  postRevisions,
  series,
  postTags,
  posts,
  reactions,
  tagFollows,
  tags,
  users,
} from "@/db/schema";
import { escapeLike } from "@/lib/like";
import type { FeedCursor } from "./cursor";
import type { PostSection } from "./sections";

/**
 * Publicly visible right now: published, and not scheduled for later.
 * Every public query must use this, or scheduled posts leak early.
 */
export function isLive() {
  return and(
    eq(posts.status, "published"),
    lte(posts.publishedAt, sql`now()`),
  )!;
}

/** A database or a transaction: repositories work inside either. */
export type Executor = Pick<
  PostgresJsDatabase,
  "select" | "insert" | "update" | "delete"
>;

export type PostRow = typeof posts.$inferSelect;
type NewPost = typeof posts.$inferInsert;
type PostChanges = Partial<Omit<NewPost, "id" | "authorId" | "slug">>;

export async function insertPost(db: Executor, values: NewPost) {
  const [row] = await db.insert(posts).values(values).returning();
  return row;
}

// Ownership is part of every WHERE: a non-owner simply matches no row.
const owned = (postId: string, authorId: string) =>
  and(eq(posts.id, postId), eq(posts.authorId, authorId));

export async function findOwnedPost(
  db: Executor,
  postId: string,
  authorId: string,
): Promise<PostRow | undefined> {
  const [row] = await db.select().from(posts).where(owned(postId, authorId));
  return row;
}

export async function updateOwnedPost(
  db: Executor,
  postId: string,
  authorId: string,
  changes: PostChanges,
): Promise<PostRow | undefined> {
  // A moderator's takedown (archived) is final: authors can edit the text but
  // never change the status. Checked in the UPDATE itself, so no race.
  const where =
    changes.status === undefined
      ? owned(postId, authorId)
      : and(owned(postId, authorId), ne(posts.status, "archived"));
  const [row] = await db.update(posts).set(changes).where(where).returning();
  return row;
}

export async function deleteOwnedPost(
  db: Executor,
  postId: string,
  authorId: string,
): Promise<boolean> {
  const rows = await db
    .delete(posts)
    .where(owned(postId, authorId))
    .returning({ id: posts.id });
  return rows.length > 0;
}

export async function replacePostTags(
  db: Executor,
  postId: string,
  names: string[],
): Promise<void> {
  await db.delete(postTags).where(eq(postTags.postId, postId));
  if (names.length === 0) return;
  await db
    .insert(tags)
    .values(names.map((name) => ({ name })))
    .onConflictDoNothing({ target: tags.name });
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(inArray(tags.name, names));
  await db.insert(postTags).values(rows.map((r) => ({ postId, tagId: r.id })));
}

export async function findTagNames(
  db: Executor,
  postId: string,
): Promise<string[]> {
  const rows = await db
    .select({ name: tags.name })
    .from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId))
    .where(eq(postTags.postId, postId))
    .orderBy(asc(tags.name));
  return rows.map((r) => r.name);
}

export async function findPublishedByAuthorAndSlug(
  db: Executor,
  username: string,
  slug: string,
) {
  const [row] = await db
    .select({
      post: posts,
      author: {
        username: users.username,
        name: users.name,
        image: users.image,
      },
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(eq(users.username, username), eq(posts.slug, slug), isLive()));
  return row;
}

export async function listPostsByAuthor(db: Executor, authorId: string) {
  return db
    .select({
      id: posts.id,
      authorId: posts.authorId,
      title: posts.title,
      slug: posts.slug,
      status: posts.status,
      publishedAt: posts.publishedAt,
      updatedAt: posts.updatedAt,
    })
    .from(posts)
    .where(eq(posts.authorId, authorId))
    .orderBy(desc(posts.createdAt), desc(posts.id));
}

export type FeedQuery = {
  cursor: FeedCursor | null;
  limit: number;
  tag?: string;
  section?: PostSection;
  username?: string;
  /** Only posts by people, or with tags, this user follows. */
  followedBy?: string;
};

/** What a feed card shows. */
const feedColumns = {
  id: posts.id,
  title: posts.title,
  slug: posts.slug,
  excerpt: posts.excerpt,
  readingMinutes: posts.readingMinutes,
  publishedAt: posts.publishedAt,
  coverImageId: posts.coverImageId,
  section: posts.section,
  author: { username: users.username, name: users.name, image: users.image },
};

/** Published posts, newest first; served by posts_feed_idx. */
export async function listPublished(
  db: Executor,
  { cursor, limit, tag, section, username, followedBy }: FeedQuery,
) {
  const conditions: SQL[] = [isLive()];
  if (section) conditions.push(eq(posts.section, section));
  if (cursor) {
    // Row comparison = "strictly after the last post of the previous page".
    // Raw sql params carry no type, so cast explicitly (a bare Date won't serialize).
    conditions.push(
      sql`(${posts.publishedAt}, ${posts.id}) < (${cursor.publishedAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`,
    );
  }
  if (username) conditions.push(eq(users.username, username));
  if (followedBy) {
    // Two IN subqueries joined by OR, so a post matching both shows once.
    conditions.push(
      or(
        inArray(
          posts.authorId,
          db
            .select({ id: follows.followeeId })
            .from(follows)
            .where(eq(follows.followerId, followedBy)),
        ),
        inArray(
          posts.id,
          db
            .select({ id: postTags.postId })
            .from(postTags)
            .innerJoin(tagFollows, eq(tagFollows.tagId, postTags.tagId))
            .where(eq(tagFollows.userId, followedBy)),
        ),
      )!,
    );
  }
  if (tag) {
    conditions.push(
      inArray(
        posts.id,
        db
          .select({ id: postTags.postId })
          .from(postTags)
          .innerJoin(tags, eq(tags.id, postTags.tagId))
          .where(eq(tags.name, tag)),
      ),
    );
  }
  return db
    .select(feedColumns)
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(...conditions))
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(limit);
}

/** Tags for a whole page of posts in one query (no N+1). */
export async function findTagNamesForPosts(
  db: Executor,
  postIds: string[],
): Promise<Map<string, string[]>> {
  const byPost = new Map<string, string[]>();
  if (postIds.length === 0) return byPost;
  const rows = await db
    .select({ postId: postTags.postId, name: tags.name })
    .from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId))
    .where(inArray(postTags.postId, postIds))
    .orderBy(asc(tags.name));
  for (const { postId, name } of rows) {
    byPost.set(postId, [...(byPost.get(postId) ?? []), name]);
  }
  return byPost;
}

export type CardStats = {
  reactionCount: number;
  commentCount: number;
  saved: boolean;
};

/** Engagement for a whole page of cards: three queries, however many posts. */
export async function findCardStats(
  db: Executor,
  postIds: string[],
  viewerId?: string,
): Promise<Map<string, CardStats>> {
  const stats = new Map<string, CardStats>(
    postIds.map((id) => [
      id,
      { reactionCount: 0, commentCount: 0, saved: false },
    ]),
  );
  if (postIds.length === 0) return stats;
  const [reactionRows, commentRows, savedRows] = await Promise.all([
    db
      .select({ postId: reactions.postId, total: count() })
      .from(reactions)
      .where(inArray(reactions.postId, postIds))
      .groupBy(reactions.postId),
    db
      .select({ postId: comments.postId, total: count() })
      .from(comments)
      .where(and(inArray(comments.postId, postIds), isNull(comments.deletedAt)))
      .groupBy(comments.postId),
    viewerId
      ? db
          .select({ postId: bookmarks.postId })
          .from(bookmarks)
          .where(
            and(
              eq(bookmarks.userId, viewerId),
              inArray(bookmarks.postId, postIds),
            ),
          )
      : Promise.resolve([]),
  ]);
  for (const { postId, total } of reactionRows) {
    stats.get(postId)!.reactionCount = total;
  }
  for (const { postId, total } of commentRows) {
    stats.get(postId)!.commentCount = total;
  }
  for (const { postId } of savedRows) stats.get(postId)!.saved = true;
  return stats;
}

/** Tags on live posts published since `since`, most used first. */
export async function listPopularTags(
  db: Executor,
  since: Date,
  limit: number,
) {
  return db
    .select({ name: tags.name, posts: count() })
    .from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId))
    .innerJoin(posts, eq(posts.id, postTags.postId))
    .where(and(isLive(), gte(posts.publishedAt, since)))
    .groupBy(tags.id)
    .orderBy(desc(count()), asc(tags.name))
    .limit(limit);
}

/** Active writers with recent live posts, minus the viewer and whom they follow. */
export async function listSuggestedAuthors(
  db: Executor,
  viewerId: string | undefined,
  since: Date,
  limit: number,
) {
  const conditions: SQL[] = [
    isLive(),
    gte(posts.publishedAt, since),
    eq(users.status, "active"),
  ];
  if (viewerId) {
    conditions.push(
      ne(users.id, viewerId),
      notInArray(
        users.id,
        db
          .select({ id: follows.followeeId })
          .from(follows)
          .where(eq(follows.followerId, viewerId)),
      ),
    );
  }
  return db
    .select({
      username: users.username,
      name: users.name,
      image: users.image,
      posts: count(),
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(...conditions))
    .groupBy(users.id)
    .orderBy(desc(count()), asc(users.username))
    .limit(limit);
}

export async function listFollowedTagNames(db: Executor, userId: string) {
  const rows = await db
    .select({ name: tags.name })
    .from(tagFollows)
    .innerJoin(tags, eq(tags.id, tagFollows.tagId))
    .where(eq(tagFollows.userId, userId))
    .orderBy(asc(tags.name));
  return rows.map((r) => r.name);
}

export async function findAuthor(db: Executor, username: string) {
  const [row] = await db
    .select({
      username: users.username,
      name: users.name,
      image: users.image,
      bio: users.bio,
      website: users.website,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(eq(users.username, username), eq(users.status, "active")));
  return row ?? null;
}

/** Sitemap files hold at most 50,000 URLs; one slot is the home page. */
export const SITEMAP_MAX_POSTS = 50_000 - 1;

export async function listSitemapEntries(db: Executor) {
  return db
    .select({
      username: users.username,
      slug: posts.slug,
      updatedAt: posts.updatedAt,
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(isLive())
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(SITEMAP_MAX_POSTS);
}

/** Full-text match on title + body, best first; served by posts_search_idx. */
export async function searchPosts(db: Executor, query: string, limit: number) {
  // websearch_to_tsquery accepts any user input without syntax errors.
  const tsQuery = sql`websearch_to_tsquery('english', ${query})`;
  return db
    .select(feedColumns)
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(isLive(), sql`${posts.searchVector} @@ ${tsQuery}`))
    .orderBy(
      sql`ts_rank(${posts.searchVector}, ${tsQuery}) desc`,
      desc(posts.publishedAt),
    )
    .limit(limit);
}

export async function searchTags(db: Executor, prefix: string, limit: number) {
  const rows = await db
    .select({ name: tags.name })
    .from(tags)
    .where(
      and(
        like(tags.name, `${escapeLike(prefix)}%`),
        // Tags are created on draft save; only reveal ones on a published post.
        inArray(
          tags.id,
          db
            .select({ id: postTags.tagId })
            .from(postTags)
            .innerJoin(posts, eq(posts.id, postTags.postId))
            .where(isLive()),
        ),
      ),
    )
    .orderBy(asc(tags.name))
    .limit(limit);
  return rows.map((r) => r.name);
}

export async function searchPeople(db: Executor, query: string, limit: number) {
  const pattern = escapeLike(query);
  return db
    .select({ username: users.username, name: users.name, image: users.image })
    .from(users)
    .where(
      and(
        eq(users.status, "active"),
        or(
          ilike(users.username, `${pattern}%`),
          ilike(users.name, `%${pattern}%`),
        ),
      ),
    )
    .orderBy(asc(users.username))
    .limit(limit);
}

/** Admin-picked posts for the home page; served by posts_featured_idx. */
export async function listFeatured(db: Executor, limit: number) {
  return db
    .select(feedColumns)
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(isLive(), sql`${posts.featuredAt} is not null`))
    .orderBy(desc(posts.featuredAt))
    .limit(limit);
}

// shortcut: top 20 of the last 7 days, counted live; move to a precomputed
// score (post_stats) when traffic makes this query slow.
export async function listTop(db: Executor, since: Date, limit: number) {
  return db
    .select(feedColumns)
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .leftJoin(reactions, eq(reactions.postId, posts.id))
    .where(and(isLive(), gte(posts.publishedAt, since)))
    .groupBy(posts.id, users.id)
    .orderBy(desc(count(reactions.postId)), desc(posts.publishedAt))
    .limit(limit);
}

export const MAX_REVISIONS = 20;

/** Stores the version being replaced, then trims to the newest MAX_REVISIONS. */
export async function saveRevision(
  db: Executor,
  values: { postId: string; title: string; contentMd: string },
) {
  await db.insert(postRevisions).values(values);
  const keep = db
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(eq(postRevisions.postId, values.postId))
    .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id))
    .limit(MAX_REVISIONS);
  await db
    .delete(postRevisions)
    .where(
      and(
        eq(postRevisions.postId, values.postId),
        sql`${postRevisions.id} not in ${keep}`,
      ),
    );
}

export async function listRevisions(db: Executor, postId: string) {
  return db
    .select({
      id: postRevisions.id,
      title: postRevisions.title,
      createdAt: postRevisions.createdAt,
    })
    .from(postRevisions)
    .where(eq(postRevisions.postId, postId))
    .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id));
}

export async function findRevision(
  db: Executor,
  postId: string,
  revisionId: string,
) {
  const [row] = await db
    .select()
    .from(postRevisions)
    .where(
      and(eq(postRevisions.postId, postId), eq(postRevisions.id, revisionId)),
    );
  return row ?? null;
}

/** True when the post is publicly visible right now (see isLive). */
export async function isPostLive(db: Executor, postId: string) {
  const rows = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, postId), isLive()));
  return rows.length > 0;
}

/** The author's series with this name (case-insensitive), created if missing. */
export async function findOrCreateSeries(
  db: Executor,
  authorId: string,
  title: string,
) {
  await db.insert(series).values({ authorId, title }).onConflictDoNothing();
  const [row] = await db
    .select({ id: series.id })
    .from(series)
    .where(
      and(
        eq(series.authorId, authorId),
        sql`lower(${series.title}) = lower(${title})`,
      ),
    );
  return row.id;
}

/** Title plus the live parts of a series, in writing order. */
export async function findSeriesWithLiveParts(db: Executor, seriesId: string) {
  const [info] = await db
    .select({ title: series.title })
    .from(series)
    .where(eq(series.id, seriesId));
  if (!info) return null;
  const parts = await db
    .select({ id: posts.id, title: posts.title, slug: posts.slug })
    .from(posts)
    .where(and(eq(posts.seriesId, seriesId), isLive()))
    .orderBy(asc(posts.createdAt), asc(posts.id));
  return { title: info.title, parts };
}
