import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { imageUrl, imageUrlPrefix, isOwnUploadId } from "@/lib/cloudinary";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "./cursor";
import { renderMarkdown } from "./markdown";
import {
  type CardStats,
  deleteOwnedPost,
  type Executor,
  findCardStats,
  listFollowedTagNames,
  listPopularTags,
  listSuggestedAuthors,
  findAuthor,
  findOwnedPost,
  findOrCreateSeries,
  findPublishedByAuthorAndSlug,
  findSeriesWithLiveParts,
  findRevision,
  findTagNames,
  findTagNamesForPosts,
  listFeatured,
  insertPost,
  listPostsByAuthor,
  listPublished,
  listRevisions,
  listTop,
  listSitemapEntries,
  searchPeople,
  searchPosts,
  searchTags,
  type PostRow,
  replacePostTags,
  saveRevision,
  updateOwnedPost,
} from "./repository";
import {
  normalizeTag,
  type PostInput,
  postIdSchema,
  postInputSchema,
} from "./schemas";

export const FEED_PAGE_SIZE = 20;
const FEATURED_LIMIT = 3;
const TOP_LIMIT = 20;
const MAX_SCHEDULE_MS = 365 * 86_400_000;
const TOP_WINDOW_MS = 7 * 86_400_000;
const SEARCH_MAX_CHARS = 100;
const SEARCH_POST_LIMIT = 20;
const SEARCH_TAG_LIMIT = 10;
const SEARCH_PEOPLE_LIMIT = 5;
const DISCOVER_WINDOW_MS = 30 * 86_400_000;
const SIDEBAR_TRENDING_LIMIT = 5;
const SIDEBAR_TAG_LIMIT = 12;
const SIDEBAR_AUTHOR_LIMIT = 4;
const NO_STATS: CardStats = { reactionCount: 0, commentCount: 0, saved: false };

export type FeedRequest = {
  cursor?: string;
  tag?: string;
  section?: PostSection;
  username?: string;
  followedBy?: string;
  /** Signed-in reader: cards then show whether they saved each post. */
  viewerId?: string;
  limit?: number;
};
import type { PostSection } from "./sections";
import { generatePostSlug } from "./slug";

export type PostErrorCode = "NOT_FOUND" | "INVALID";

export class PostError extends Error {
  constructor(
    readonly code: PostErrorCode,
    message: string,
    readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super(message);
    this.name = "PostError";
  }
}

// Same answer for "doesn't exist" and "not yours", so ids can't be probed.
const notFound = () => new PostError("NOT_FOUND", "Post not found");

function parseInput(input: unknown): PostInput {
  const result = postInputSchema.safeParse(input);
  if (!result.success) {
    throw new PostError(
      "INVALID",
      "Please fix the highlighted fields",
      z.flattenError(result.error).fieldErrors,
    );
  }
  return result.data;
}

function assertPostId(postId: string): void {
  if (!postIdSchema.safeParse(postId).success) throw notFound();
}

async function renderFields(input: PostInput, cloudName?: string) {
  const { html, excerpt, readingMinutes } = await renderMarkdown(
    input.contentMd,
    { imageUrlPrefix: cloudName && imageUrlPrefix(cloudName) },
  );
  return {
    title: input.title,
    contentMd: input.contentMd,
    contentHtml: html,
    excerpt,
    readingMinutes,
    ...(input.section ? { section: input.section } : {}),
  };
}

async function withTags(db: Executor, post: PostRow) {
  return { ...post, tags: await findTagNames(db, post.id) };
}

/** Absent: leave the cover alone. "": remove it. Otherwise it must be the author's own upload. */
function coverField(input: PostInput, authorId: string) {
  const id = input.coverImageId;
  if (id === undefined) return {};
  if (id && !isOwnUploadId("posts", id, authorId)) {
    throw new PostError("INVALID", "That cover image can't be used", {
      coverImageId: ["Upload the cover again"],
    });
  }
  return { coverImageId: id || null };
}

/** cloudName is unset when uploads aren't configured: then no images are shown. */
export function createPostService({
  db,
  cloudName,
}: {
  db: PostgresJsDatabase;
  cloudName?: string;
}) {
  const coverUrl = (post: { coverImageId: string | null }) =>
    cloudName && post.coverImageId
      ? imageUrl(cloudName, post.coverImageId, "cover")
      : null;

  /** Feed rows -> cards: cover URL, tags and engagement, batched per page. */
  async function toCards<T extends { id: string; coverImageId: string | null }>(
    rows: T[],
    viewerId?: string,
  ) {
    const ids = rows.map((p) => p.id);
    const [tagsByPost, stats] = await Promise.all([
      findTagNamesForPosts(db, ids),
      findCardStats(db, ids, viewerId),
    ]);
    return rows.map((p) => ({
      ...p,
      coverUrl: coverUrl(p),
      tags: tagsByPost.get(p.id) ?? [],
      ...(stats.get(p.id) ?? NO_STATS),
    }));
  }

  async function seriesBox(seriesId: string, currentId: string) {
    const found = await findSeriesWithLiveParts(db, seriesId);
    if (!found) return null;
    return {
      title: found.title,
      parts: found.parts.map((p) => ({
        title: p.title,
        slug: p.slug,
        current: p.id === currentId,
      })),
    };
  }

  return {
    async createDraft(authorId: string, input: unknown) {
      const data = parseInput(input);
      const fields = {
        ...(await renderFields(data, cloudName)),
        ...coverField(data, authorId),
      };
      return db.transaction(async (tx) => {
        const seriesId = data.series
          ? await findOrCreateSeries(tx, authorId, data.series)
          : null;
        const post = await insertPost(tx, {
          seriesId,
          ...fields,
          authorId,
          slug: generatePostSlug(data.title),
        });
        await replacePostTags(tx, post.id, data.tags);
        return withTags(tx, post);
      });
    },

    async update(authorId: string, postId: string, input: unknown) {
      assertPostId(postId);
      const data = parseInput(input);
      const fields = {
        ...(await renderFields(data, cloudName)),
        ...coverField(data, authorId),
      };
      return db.transaction(async (tx) => {
        const current = await findOwnedPost(tx, postId, authorId);
        if (!current) throw notFound();
        // Keep the version being replaced, but only when something changed.
        if (
          current.title !== fields.title ||
          current.contentMd !== fields.contentMd
        ) {
          await saveRevision(tx, {
            postId,
            title: current.title,
            contentMd: current.contentMd,
          });
        }
        const post = await updateOwnedPost(tx, postId, authorId, {
          ...fields,
          // Absent: leave series alone (e.g. restoring a revision).
          ...(data.series === undefined
            ? {}
            : {
                seriesId: data.series
                  ? await findOrCreateSeries(tx, authorId, data.series)
                  : null,
              }),
        });
        if (!post) throw notFound();
        await replacePostTags(tx, post.id, data.tags);
        return withTags(tx, post);
      });
    },

    async listRevisions(authorId: string, postId: string) {
      assertPostId(postId);
      if (!(await findOwnedPost(db, postId, authorId))) throw notFound();
      return listRevisions(db, postId);
    },

    /** Restoring is a normal save, so the replaced version is kept too. */
    async restoreRevision(
      authorId: string,
      postId: string,
      revisionId: string,
    ) {
      assertPostId(postId);
      assertPostId(revisionId);
      if (!(await findOwnedPost(db, postId, authorId))) throw notFound();
      const revision = await findRevision(db, postId, revisionId);
      if (!revision) throw notFound();
      return this.update(authorId, postId, {
        title: revision.title,
        contentMd: revision.contentMd,
        tags: await findTagNames(db, postId),
      });
    },

    /** With `at`, the post is scheduled: public queries hide it until then (isLive). */
    async publish(authorId: string, postId: string, at?: Date) {
      assertPostId(postId);
      if (
        at &&
        !(
          at.getTime() > Date.now() &&
          at.getTime() < Date.now() + MAX_SCHEDULE_MS
        )
      ) {
        throw new PostError("INVALID", "Pick a time in the next 12 months", {
          publishAt: ["Pick a future time within a year"],
        });
      }
      const post = await findOwnedPost(db, postId, authorId);
      if (!post) throw notFound();
      // Archived = taken down by a moderator (reports): it stays down.
      if (post.status === "archived") {
        throw new PostError("INVALID", "A moderator removed this post");
      }
      if (!post.contentMd.trim()) {
        throw new PostError("INVALID", "Write something before publishing", {
          contentMd: ["Post is empty"],
        });
      }
      const published = await updateOwnedPost(db, postId, authorId, {
        status: "published",
        publishedAt: at ?? post.publishedAt ?? new Date(),
      });
      if (!published) throw notFound();
      return published;
    },

    async unpublish(authorId: string, postId: string) {
      assertPostId(postId);
      const post = await updateOwnedPost(db, postId, authorId, {
        status: "draft",
      });
      if (!post) throw notFound();
      return post;
    },

    async remove(authorId: string, postId: string) {
      assertPostId(postId);
      if (!(await deleteOwnedPost(db, postId, authorId))) throw notFound();
    },

    async getForEdit(authorId: string, postId: string) {
      assertPostId(postId);
      const post = await findOwnedPost(db, postId, authorId);
      if (!post) throw notFound();
      const seriesInfo = post.seriesId
        ? await findSeriesWithLiveParts(db, post.seriesId)
        : null;
      return {
        ...(await withTags(db, post)),
        seriesTitle: seriesInfo?.title ?? "",
        coverUrl: coverUrl(post),
      };
    },

    async getPublished(username: string, slug: string) {
      const row = await findPublishedByAuthorAndSlug(db, username, slug);
      if (!row) return null;
      return {
        ...row.post,
        author: row.author,
        coverUrl: coverUrl(row.post),
        tags: await findTagNames(db, row.post.id),
        series: row.post.seriesId
          ? await seriesBox(row.post.seriesId, row.post.id)
          : null,
      };
    },

    /** The same HTML a save would store, for the editor's preview tab. */
    async preview(markdown: string) {
      return (
        await renderFields(
          { title: "", contentMd: markdown, tags: [] },
          cloudName,
        )
      ).contentHtml;
    },

    listMine(authorId: string) {
      return listPostsByAuthor(db, authorId);
    },

    async listFeed({
      cursor,
      tag,
      section,
      username,
      followedBy,
      viewerId,
      limit = FEED_PAGE_SIZE,
    }: FeedRequest) {
      // One extra row tells us whether another page exists, without a COUNT.
      const rows = await listPublished(db, {
        cursor: cursor ? decodeCursor(cursor) : null,
        limit: limit + 1,
        section,
        tag: tag === undefined ? undefined : normalizeTag(tag) || "-",
        username,
        followedBy,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return {
        posts: await toCards(page, viewerId),
        nextCursor:
          rows.length > limit && last?.publishedAt
            ? encodeCursor({ publishedAt: last.publishedAt, id: last.id })
            : null,
      };
    },

    async listTop(viewerId?: string) {
      const since = new Date(Date.now() - TOP_WINDOW_MS);
      return toCards(await listTop(db, since, TOP_LIMIT), viewerId);
    },

    /** Everything the home sidebars show, in one round of parallel queries. */
    async discover(viewerId?: string) {
      const now = Date.now();
      const recent = new Date(now - DISCOVER_WINDOW_MS);
      const [trending, popularTags, suggestedAuthors, followedTags] =
        await Promise.all([
          listTop(db, new Date(now - TOP_WINDOW_MS), SIDEBAR_TRENDING_LIMIT),
          listPopularTags(db, recent, SIDEBAR_TAG_LIMIT),
          listSuggestedAuthors(db, viewerId, recent, SIDEBAR_AUTHOR_LIMIT),
          viewerId ? listFollowedTagNames(db, viewerId) : [],
        ]);
      return { trending, popularTags, suggestedAuthors, followedTags };
    },

    async listFeatured(viewerId?: string) {
      return toCards(await listFeatured(db, FEATURED_LIMIT), viewerId);
    },

    getAuthor(username: string) {
      return findAuthor(db, username);
    },

    listSitemapEntries() {
      return listSitemapEntries(db);
    },

    /** Posts by full text, tags by prefix, people by username/name. */
    async search(rawQuery: string) {
      const query = rawQuery.trim().slice(0, SEARCH_MAX_CHARS);
      if (!query) return { posts: [], tags: [], people: [] };
      const tagPrefix = normalizeTag(query);
      const [found, tagNames, people] = await Promise.all([
        searchPosts(db, query, SEARCH_POST_LIMIT),
        tagPrefix ? searchTags(db, tagPrefix, SEARCH_TAG_LIMIT) : [],
        searchPeople(db, query, SEARCH_PEOPLE_LIMIT),
      ]);
      const tagsByPost = await findTagNamesForPosts(
        db,
        found.map((p) => p.id),
      );
      return {
        posts: found.map((p) => ({ ...p, tags: tagsByPost.get(p.id) ?? [] })),
        tags: tagNames,
        people,
      };
    },
  };
}

export type PostService = ReturnType<typeof createPostService>;
