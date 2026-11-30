import { createPostService } from "@/features/posts/service";
import { getDb } from "@/lib/db";

export const postService = createPostService({ db: getDb() });
