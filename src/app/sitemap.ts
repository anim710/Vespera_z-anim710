import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { POST_SECTIONS } from "@/features/posts/sections";
import { postService } from "@/lib/posts";
import { siteUrl } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built from the database, so render per request (builds have no database).
  await connection();
  const entries = await postService.listSitemapEntries();
  return [
    { url: `${siteUrl}/`, changeFrequency: "hourly", priority: 1 },
    ...POST_SECTIONS.map((section) => ({
      url: `${siteUrl}/s/${section}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    { url: `${siteUrl}/privacy`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${siteUrl}/terms`, changeFrequency: "yearly", priority: 0.1 },
    ...entries.map((entry) => ({
      url: `${siteUrl}/${entry.username}/${entry.slug}`,
      lastModified: entry.updatedAt,
    })),
  ];
}
