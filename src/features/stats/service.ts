import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { comments, postViews, posts, reactions } from "@/db/schema";

const todayUtc = () => new Date().toISOString().slice(0, 10);

export function createStatsService({ db }: { db: PostgresJsDatabase }) {
  return {
    /** +1 view for the post today (UTC); one atomic upsert per view. */
    async recordView(postId: string, day: string = todayUtc()) {
      await db
        .insert(postViews)
        .values({ postId, day, views: 1 })
        .onConflictDoUpdate({
          target: [postViews.postId, postViews.day],
          set: { views: sql`${postViews.views} + 1` },
        });
    },

    /** One row per post of this author, newest first, with lifetime totals. */
    listForAuthor(authorId: string) {
      return db
        .select({
          id: posts.id,
          title: posts.title,
          slug: posts.slug,
          status: posts.status,
          publishedAt: posts.publishedAt,
          // Fully qualified on purpose: inside raw sql Drizzle renders bare column
          // names, which a subquery can bind to its own table instead of posts.
          views: sql<number>`coalesce((select sum(pv.views) from post_views pv where pv.post_id = "posts"."id"), 0)::int`,
          reactions: db.$count(reactions, eq(reactions.postId, posts.id)),
          comments: db.$count(
            comments,
            and(eq(comments.postId, posts.id), isNull(comments.deletedAt)),
          ),
        })
        .from(posts)
        .where(eq(posts.authorId, authorId))
        .orderBy(desc(posts.createdAt));
    },
  };
}
