import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import { findTagNamesForPosts } from "@/features/posts/repository";
import {
  deleteUser,
  findProfile,
  listPostsForExport,
  updateImage,
  updateProfile,
} from "./repository";
import { imageUrl, isOwnUploadId } from "@/lib/cloudinary";
import { profileInputSchema } from "./schemas";

export type UserErrorCode = "NOT_FOUND" | "INVALID";

export class UserError extends Error {
  constructor(
    readonly code: UserErrorCode,
    message: string,
    readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super(message);
    this.name = "UserError";
  }
}

const notFound = () => new UserError("NOT_FOUND", "Account not found");

export function createUserService({ db }: { db: PostgresJsDatabase }) {
  return {
    getProfile(userId: string) {
      return findProfile(db, userId);
    },

    async updateProfile(userId: string, input: unknown) {
      const result = profileInputSchema.safeParse(input);
      if (!result.success) {
        throw new UserError(
          "INVALID",
          "Please fix the highlighted fields",
          z.flattenError(result.error).fieldErrors,
        );
      }
      if (!(await updateProfile(db, userId, result.data))) throw notFound();
    },

    /** Everything the user wrote, in a portable shape (GDPR data portability). */
    async exportData(userId: string) {
      const user = await findProfile(db, userId);
      if (!user) throw notFound();
      const posts = await listPostsForExport(db, userId);
      const tagsByPost = await findTagNamesForPosts(
        db,
        posts.map((p) => p.id),
      );
      return {
        exportedAt: new Date().toISOString(),
        user,
        posts: posts.map((p) => ({ ...p, tags: tagsByPost.get(p.id) ?? [] })),
      };
    },

    /** Only an upload in the user's own folder; the URL is built here, never taken from the client. */
    async setAvatar(userId: string, publicId: string, cloudName: string) {
      if (!isOwnUploadId("avatars", publicId, userId)) {
        throw new UserError("INVALID", "That image can't be used");
      }
      await updateImage(db, userId, imageUrl(cloudName, publicId, "avatar"));
    },

    /** Hard delete (user decision): posts go with the account. */
    async deleteAccount(userId: string, typedUsername: string) {
      const user = await findProfile(db, userId);
      if (!user) throw notFound();
      if (typedUsername.trim() !== user.username) {
        throw new UserError("INVALID", "Type your username to confirm", {
          confirm: ["That doesn't match your username"],
        });
      }
      if (!(await deleteUser(db, userId))) throw notFound();
    },
  };
}

export type UserService = ReturnType<typeof createUserService>;
