import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { postTags, posts, tags, users } from "@/db/schema";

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
  const [row] = await db
    .update(posts)
    .set(changes)
    .where(owned(postId, authorId))
    .returning();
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
    .where(
      and(
        eq(users.username, username),
        eq(posts.slug, slug),
        eq(posts.status, "published"),
      ),
    );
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
