import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Private and app-only pages have nothing for search engines.
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/new", "/posts/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
