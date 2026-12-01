import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { findPostAuthorId, notify } from "@/features/notifications/repository";
import { z } from "zod";
import { REACTION_TYPES } from "@/db/schema";
import { findTagNamesForPosts, isPostLive } from "@/features/posts/repository";
import { normalizeTag } from "@/features/posts/schemas";
import {
  countReactions,
  findActiveUserId,
  findTagId,
  isFollowing,
  isFollowingTagId,
  findOwnReactions,
  hasBookmark,
  listBookmarkedPosts,
  toggleBookmarkRow,
  toggleFollowRow,
  toggleReactionRow,
  toggleTagFollowRow,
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
      !(await isPostLive(db, postId))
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
      return db.transaction(async (tx) => {
        const added = await toggleReactionRow(tx, {
          postId,
          userId,
          type: parsed.data,
        });
        const authorId = added ? await findPostAuthorId(tx, postId) : null;
        if (authorId) {
          await notify(tx, {
            userId: authorId,
            actorId: userId,
            type: "reaction",
            postId,
          });
        }
        return added;
      });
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

    async toggleFollowUser(userId: string, username: string) {
      const followeeId = await findActiveUserId(db, username);
      if (!followeeId) throw new EngagementError("NOT_FOUND", "User not found");
      if (followeeId === userId) {
        throw new EngagementError("INVALID", "You can't follow yourself");
      }
      return db.transaction(async (tx) => {
        const added = await toggleFollowRow(tx, {
          followerId: userId,
          followeeId,
        });
        if (added) {
          await notify(tx, {
            userId: followeeId,
            actorId: userId,
            type: "follow",
          });
        }
        return added;
      });
    },

    async isFollowingUser(userId: string, username: string) {
      const followeeId = await findActiveUserId(db, username);
      return followeeId ? isFollowing(db, userId, followeeId) : false;
    },

    async toggleFollowTag(userId: string, rawTag: string) {
      const tagId = await findTagId(db, normalizeTag(rawTag));
      if (!tagId) throw new EngagementError("NOT_FOUND", "Tag not found");
      return toggleTagFollowRow(db, { userId, tagId });
    },

    async isFollowingTag(userId: string, rawTag: string) {
      const tagId = await findTagId(db, normalizeTag(rawTag));
      return tagId ? isFollowingTagId(db, userId, tagId) : false;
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
