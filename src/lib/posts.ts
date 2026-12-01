import { createPostService } from "@/features/posts/service";
import { getDb } from "@/lib/db";
import { parseEnv } from "@/lib/env";

export const postService = createPostService({
  db: getDb(),
  cloudName: parseEnv(process.env).CLOUDINARY_CLOUD_NAME,
});
