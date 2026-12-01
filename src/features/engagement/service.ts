import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import { REACTION_TYPES } from "@/db/schema";
import { findTagNamesForPosts } from "@/features/posts/repository";
import {
  countReactions,
  findOwnReactions,
  hasBookmark,
  isPublished,
  listBookmarkedPosts,
  toggleBookmarkRow,
  toggleReactionRow,
} from "./repository";

export type ReactionType = (typeof REACTION_TYPES)[number];
export type EngagementErrorCode = "NOT_FOUND" | "INVALID";

export class EngagementError extends Error {
  constructor(
    readonly code: EngagementErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "EngagementError";
  }
}

const idSchema = z.uuid();
const typeSchema = z.enum(REACTION_TYPES);

export function createEngagementService({ db }: { db: PostgresJsDatabase }) {
  /** Only published posts can be reacted to or saved. */
  async function requirePublished(postId: string) {
    if (
      !idSchema.safeParse(postId).success ||
      !(await isPublished(db, postId))
    ) {
      throw new EngagementError("NOT_FOUND", "Post not found");
    }
  }

  return {
    async toggleReaction(userId: string, postId: string, type: string) {
      const parsed = typeSchema.safeParse(type);
      if (!parsed.success)
        throw new EngagementError("INVALID", "Unknown reaction");
      await requirePublished(postId);
      return toggleReactionRow(db, { postId, userId, type: parsed.data });
    },

    async toggleBookmark(userId: string, postId: string) {
      await requirePublished(postId);
      return toggleBookmarkRow(db, { postId, userId });
    },

    async getSummary(postId: string, viewerId: string | null) {
      const totals = await countReactions(db, postId);
      const counts = Object.fromEntries(
        REACTION_TYPES.map((t) => [t, 0]),
      ) as Record<ReactionType, number>;
      for (const { type, total } of totals) counts[type] = total;
      return {
        counts,
        mine: viewerId ? await findOwnReactions(db, postId, viewerId) : [],
        bookmarked: viewerId ? await hasBookmark(db, postId, viewerId) : false,
      };
    },

    async listBookmarks(userId: string) {
      const rows = await listBookmarkedPosts(db, userId);
      const tagsByPost = await findTagNamesForPosts(
        db,
        rows.map((p) => p.id),
      );
      return rows.map((p) => ({ ...p, tags: tagsByPost.get(p.id) ?? [] }));
    },
  };
}
