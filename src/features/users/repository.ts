import { asc, eq } from "drizzle-orm";
import { posts, users } from "@/db/schema";
import type { Executor } from "@/features/posts/repository";
import type { ProfileInput } from "./schemas";

export async function findProfile(db: Executor, userId: string) {
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      username: users.username,
      bio: users.bio,
      website: users.website,
      image: users.image,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

export async function updateProfile(
  db: Executor,
  userId: string,
  values: ProfileInput,
) {
  const rows = await db
    .update(users)
    .set(values)
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  return rows.length > 0;
}

/** Explicit columns: an export must never pick up hashes, tokens or HTML caches. */
export async function listPostsForExport(db: Executor, authorId: string) {
  return db
    .select({
      id: posts.id,
      title: posts.title,
      slug: posts.slug,
      status: posts.status,
      contentMd: posts.contentMd,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      publishedAt: posts.publishedAt,
    })
    .from(posts)
    .where(eq(posts.authorId, authorId))
    .orderBy(asc(posts.createdAt));
}

/** Foreign keys cascade to sessions, accounts, posts and their tag links. */
export async function deleteUser(db: Executor, userId: string) {
  const rows = await db
    .delete(users)
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  return rows.length > 0;
}

export async function updateImage(db: Executor, userId: string, image: string) {
  await db.update(users).set({ image }).where(eq(users.id, userId));
}
