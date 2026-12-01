"use server";

import { refresh } from "next/cache";
import { commentService } from "@/lib/comments";
import { getDb } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { CommentError } from "./service";

export type CommentState = { error?: string; savedAt?: number };

const COMMENT_LIMIT = { max: 20, windowMs: 10 * 60_000 };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** One action for create / edit / delete, chosen by the form's `intent`. */
export async function commentAction(
  _prev: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const user = await requireUser();
  const intent = field(formData, "intent");
  const commentId = field(formData, "commentId");
  try {
    if (intent === "delete") {
      await commentService.remove(user.id, commentId);
    } else if (intent === "edit") {
      await commentService.edit(user.id, commentId, {
        body: field(formData, "body"),
      });
    } else {
      const allowed = await consumeRateLimit(
        getDb(),
        `app:comment:${user.id}`,
        COMMENT_LIMIT,
      );
      if (!allowed) {
        return {
          error: "You're commenting too fast. Try again in a few minutes.",
        };
      }
      const parentId = field(formData, "parentId");
      await commentService.create(user.id, field(formData, "postId"), {
        body: field(formData, "body"),
        ...(parentId ? { parentId } : {}),
      });
    }
  } catch (error) {
    if (error instanceof CommentError) return { error: error.message };
    throw error;
  }
  refresh();
  return { savedAt: Date.now() };
}
