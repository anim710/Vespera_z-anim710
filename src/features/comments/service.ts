import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import {
  findLiveComment,
  findUserRole,
  insertComment,
  listCommentRows,
  softDeleteComment,
  updateOwnComment,
} from "./repository";
import { isPostLive } from "@/features/posts/repository";
import { buildCommentTree } from "./tree";

export type CommentErrorCode = "NOT_FOUND" | "INVALID";

export class CommentError extends Error {
  constructor(
    readonly code: CommentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CommentError";
  }
}

const body = z
  .string()
  .trim()
  .min(1, "Write something first")
  .max(5000, "Comments are at most 5000 characters");
const createSchema = z.strictObject({ body, parentId: z.uuid().optional() });
const editSchema = z.strictObject({ body });
const idSchema = z.uuid();

const notFound = () => new CommentError("NOT_FOUND", "Comment not found");

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new CommentError(
      "INVALID",
      result.error.issues[0]?.message ?? "Invalid comment",
    );
  }
  return result.data;
}

function assertId(id: string) {
  if (!idSchema.safeParse(id).success) throw notFound();
}

export function createCommentService({ db }: { db: PostgresJsDatabase }) {
  return {
    async listForPost(postId: string) {
      assertId(postId);
      return buildCommentTree(await listCommentRows(db, postId));
    },

    async create(authorId: string, postId: string, input: unknown) {
      assertId(postId);
      const data = parse(createSchema, input);
      if (!(await isPostLive(db, postId))) {
        throw new CommentError("NOT_FOUND", "Post not found");
      }
      if (data.parentId) {
        const parent = await findLiveComment(db, data.parentId);
        if (parent?.postId !== postId) {
          throw new CommentError(
            "INVALID",
            "You can only reply to a comment on this post",
          );
        }
      }
      return insertComment(db, {
        postId,
        authorId,
        parentId: data.parentId ?? null,
        body: data.body,
      });
    },

    async edit(authorId: string, commentId: string, input: unknown) {
      assertId(commentId);
      const data = parse(editSchema, input);
      if (!(await updateOwnComment(db, commentId, authorId, data.body))) {
        throw notFound();
      }
    },

    /** The author, or a moderator/admin, may delete. */
    async remove(userId: string, commentId: string) {
      assertId(commentId);
      const comment = await findLiveComment(db, commentId);
      if (!comment) throw notFound();
      const role = await findUserRole(db, userId);
      const canModerate = role === "moderator" || role === "admin";
      if (comment.authorId !== userId && !canModerate) throw notFound();
      await softDeleteComment(db, commentId);
    },
  };
}

export type CommentService = ReturnType<typeof createCommentService>;
