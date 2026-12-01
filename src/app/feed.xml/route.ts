import { connection } from "next/server";
import { buildRssFeed } from "@/features/posts/rss";
import { postService } from "@/lib/posts";
import { siteUrl } from "@/lib/site";

const FEED_CACHE_SECONDS = 600;

export async function GET() {
  // Built from the database, so render per request (builds have no database).
  await connection();
  const { posts } = await postService.listFeed({});
  return new Response(buildRssFeed({ siteUrl, posts }), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${FEED_CACHE_SECONDS}`,
    },
  });
}
