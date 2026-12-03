import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { POST_SECTIONS } from "../features/posts/sections";
import { uuidv7 } from "../lib/id"; // relative: drizzle-kit doesn't resolve "@/"

// Field keys follow Better Auth's core schema; column names are snake_case.
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () => uuid("id").primaryKey().$defaultFn(uuidv7);
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const USER_ROLES = ["reader", "author", "moderator", "admin"] as const;
export const USER_STATUSES = ["active", "banned"] as const;

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    bio: text("bio"),
    website: text("website"),
    username: text("username").notNull().unique(),
    role: text("role", { enum: USER_ROLES }).notNull().default("author"),
    status: text("status", { enum: USER_STATUSES }).notNull().default("active"),
    ...timestamps,
  },
  (t) => [
    // Lowercase-only values make the plain UNIQUEs case-insensitive.
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check("users_username_format", sql`${t.username} ~ '^[a-z0-9_]{3,32}$'`),
    check(
      "users_role_valid",
      sql`${t.role} in ('reader', 'author', 'moderator', 'admin')`,
    ),
    check("users_status_valid", sql`${t.status} in ('active', 'banned')`),
    check("users_bio_length", sql`char_length(${t.bio}) <= 300`),
    // Only web links: blocks javascript:, data: and other schemes on profiles.
    check(
      "users_website_format",
      sql`${t.website} ~ '^https?://' and char_length(${t.website}) <= 200`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...timestamps,
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [
    index("accounts_user_id_idx").on(t.userId),
    // One external identity can belong to only one user.
    uniqueIndex("accounts_provider_account_unique").on(
      t.providerId,
      t.accountId,
    ),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const POST_STATUSES = ["draft", "published", "archived"] as const;

export const posts = pgTable(
  "posts",
  {
    id: id(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    // Set once at creation (title words + random suffix) so URLs never change.
    slug: text("slug").notNull(),
    contentMd: text("content_md").notNull().default(""),
    // Rendered and sanitized from content_md on every save; never user-supplied.
    contentHtml: text("content_html").notNull().default(""),
    excerpt: text("excerpt").notNull().default(""),
    readingMinutes: integer("reading_minutes").notNull().default(0),
    status: text("status", { enum: POST_STATUSES }).notNull().default("draft"),
    section: text("section", { enum: POST_SECTIONS })
      .notNull()
      .default("article"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    // Set by an admin to pin the post to the home page; null = not featured.
    featuredAt: timestamp("featured_at", { withTimezone: true }),
    // Optional series membership; parts are ordered by created_at.
    seriesId: uuid("series_id").references((): AnyPgColumn => series.id, {
      onDelete: "set null",
    }),
    // Cloudinary public id inside the author's own posts folder (checked on save).
    coverImageId: text("cover_image_id"),
    // Maintained by Postgres from title + body; title matches rank higher.
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`setweight(to_tsvector('english', coalesce(title, '')), 'A') || setweight(to_tsvector('english', coalesce(content_md, '')), 'B')`,
    ),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("posts_author_slug_unique").on(t.authorId, t.slug),
    // Feed: newest published first, cursor-paginated on (published_at, id).
    index("posts_feed_idx").on(t.status, t.publishedAt.desc(), t.id.desc()),
    index("posts_author_idx").on(t.authorId, t.createdAt.desc()),
    // Section pages: same order as the feed, within one section.
    index("posts_section_feed_idx").on(
      t.section,
      t.status,
      t.publishedAt.desc(),
      t.id.desc(),
    ),
    check("posts_title_length", sql`char_length(${t.title}) between 1 and 150`),
    check(
      "posts_slug_format",
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) <= 100`,
    ),
    check(
      "posts_status_valid",
      sql`${t.status} in ('draft', 'published', 'archived')`,
    ),
    check(
      "posts_section_valid",
      sql`${t.section} in ('article', 'podcast', 'tech-talk', 'current-affairs', 'daily-news', 'video')`,
    ),
    check(
      "posts_published_has_date",
      sql`${t.status} <> 'published' or ${t.publishedAt} is not null`,
    ),
    check("posts_reading_minutes_nonneg", sql`${t.readingMinutes} >= 0`),
    index("posts_search_idx").using("gin", t.searchVector),
    index("posts_featured_idx")
      .on(t.featuredAt.desc())
      .where(sql`${t.featuredAt} is not null`),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: id(),
    // Lowercase alphanumeric, e.g. "javascript": the name is also the URL slug.
    name: text("name").notNull().unique(),
    ...timestamps,
  },
  (t) => [check("tags_name_format", sql`${t.name} ~ '^[a-z0-9]{1,30}$'`)],
);

export const postTags = pgTable(
  "post_tags",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.tagId] }),
    index("post_tags_tag_idx").on(t.tagId),
  ],
);

/**
 * Shared, database-backed rate-limit counters (works across serverless
 * instances). Better Auth writes IP-based keys; app keys start with "app:".
 */
export const rateLimits = pgTable("rate_limits", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  // Unix epoch milliseconds, as Better Auth stores it.
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const comments = pgTable(
  "comments",
  {
    id: id(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Replies point at their parent; deleting a parent row (with its post) cascades.
    parentId: uuid("parent_id").references((): AnyPgColumn => comments.id, {
      onDelete: "cascade",
    }),
    body: text("body").notNull(),
    // Soft delete: a removed comment with replies still holds its place in the thread.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("comments_post_idx").on(t.postId, t.createdAt),
    check(
      "comments_body_length",
      sql`${t.deletedAt} is not null or char_length(${t.body}) between 1 and 5000`,
    ),
    check(
      "comments_not_own_parent",
      sql`${t.parentId} is null or ${t.parentId} <> ${t.id}`,
    ),
  ],
);

export const REACTION_TYPES = ["like", "unicorn", "fire"] as const;

export const reactions = pgTable(
  "reactions",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type", { enum: REACTION_TYPES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId, t.type] }),
    index("reactions_user_idx").on(t.userId),
    check(
      "reactions_type_valid",
      sql`${t.type} in ('like', 'unicorn', 'fire')`,
    ),
  ],
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.postId] }),
    index("bookmarks_user_recent_idx").on(t.userId, t.createdAt.desc()),
  ],
);

export const follows = pgTable(
  "follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    index("follows_followee_idx").on(t.followeeId),
    check("follows_not_self", sql`${t.followerId} <> ${t.followeeId}`),
  ],
);

export const tagFollows = pgTable(
  "tag_follows",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tagId] })],
);

/** Earlier versions of a post, saved on each edit (newest 20 kept per post). */
export const postRevisions = pgTable(
  "post_revisions",
  {
    id: id(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    contentMd: text("content_md").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("post_revisions_post_idx").on(t.postId, t.createdAt.desc())],
);

/** A named sequence of one author's posts ("Part 2 of 4"). */
export const series = pgTable(
  "series",
  {
    id: id(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("series_author_title_unique").on(
      t.authorId,
      sql`lower(${t.title})`,
    ),
    check(
      "series_title_length",
      sql`char_length(${t.title}) between 1 and 100`,
    ),
  ],
);

/** Daily page-view counters per post (UTC days). */
export const postViews = pgTable(
  "post_views",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.postId, t.day] })],
);

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "inappropriate",
  "other",
] as const;
export const REPORT_STATUSES = ["open", "removed", "dismissed"] as const;

/** A reader flags a post or a comment; moderators work the open queue. */
export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Exactly one target (reports_one_target); the report goes with its target.
    postId: uuid("post_id").references(() => posts.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comments.id, {
      onDelete: "cascade",
    }),
    reason: text("reason", { enum: REPORT_REASONS }).notNull(),
    details: text("details").notNull().default(""),
    status: text("status", { enum: REPORT_STATUSES }).notNull().default("open"),
    resolvedBy: uuid("resolved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // One report per person per target (NULLs are distinct, so each index covers one kind).
    uniqueIndex("reports_reporter_post_unique").on(t.reporterId, t.postId),
    uniqueIndex("reports_reporter_comment_unique").on(
      t.reporterId,
      t.commentId,
    ),
    // Resolving a target's reports, and cascading deletes from posts/comments.
    index("reports_post_idx").on(t.postId),
    index("reports_comment_idx").on(t.commentId),
    // The moderation queue: oldest open first.
    index("reports_open_idx")
      .on(t.createdAt)
      .where(sql`${t.status} = 'open'`),
    check(
      "reports_one_target",
      sql`(${t.postId} is null) <> (${t.commentId} is null)`,
    ),
    check(
      "reports_reason_valid",
      sql`${t.reason} in ('spam', 'harassment', 'inappropriate', 'other')`,
    ),
    check(
      "reports_status_valid",
      sql`${t.status} in ('open', 'removed', 'dismissed')`,
    ),
    check("reports_details_length", sql`char_length(${t.details}) <= 500`),
  ],
);

export const NOTIFICATION_TYPES = [
  "comment",
  "reply",
  "reaction",
  "follow",
] as const;

/** In-app notifications: someone did something to your post, comment or profile. */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    // Recipient.
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type", { enum: NOTIFICATION_TYPES }).notNull(),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comments.id, {
      onDelete: "cascade",
    }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // The bell: newest first per user, and a cheap unread count.
    index("notifications_user_created_idx").on(t.userId, t.createdAt.desc()),
    index("notifications_unread_idx")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
    // Toggling a reaction or a follow off and on again doesn't notify twice.
    uniqueIndex("notifications_reaction_once")
      .on(t.userId, t.actorId, t.postId)
      .where(sql`${t.type} = 'reaction'`),
    uniqueIndex("notifications_follow_once")
      .on(t.userId, t.actorId)
      .where(sql`${t.type} = 'follow'`),
    // Cascading deletes from users, posts and comments.
    index("notifications_actor_idx").on(t.actorId),
    index("notifications_post_idx").on(t.postId),
    index("notifications_comment_idx").on(t.commentId),
    check(
      "notifications_type_valid",
      sql`${t.type} in ('comment', 'reply', 'reaction', 'follow')`,
    ),
    check("notifications_not_self", sql`${t.userId} <> ${t.actorId}`),
  ],
);
