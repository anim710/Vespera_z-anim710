import { createCommentService } from "@/features/comments/service";
import { getDb } from "@/lib/db";

export const commentService = createCommentService({ db: getDb() });
