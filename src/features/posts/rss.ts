type RssPost = {
  title: string;
  slug: string;
  excerpt: string;
  publishedAt: Date | null;
  author: { username: string; name: string };
  tags: string[];
};

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** Titles and excerpts are user-written: every one is escaped. */
function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => XML_ESCAPES[char]);
}

export function buildRssFeed({
  siteUrl,
  posts,
}: {
  siteUrl: string;
  posts: RssPost[];
}): string {
  const base = siteUrl.replace(/\/+$/, "");
  const items = posts
    .map((post) => {
      const url = `${base}/${post.author.username}/${post.slug}`;
      return [
        "<item>",
        `<title>${escapeXml(post.title)}</title>`,
        `<link>${escapeXml(url)}</link>`,
        `<guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `<description>${escapeXml(post.excerpt)}</description>`,
        `<dc:creator>${escapeXml(post.author.name)}</dc:creator>`,
        ...post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`),
        post.publishedAt
          ? `<pubDate>${post.publishedAt.toUTCString()}</pubDate>`
          : "",
        "</item>",
      ].join("");
    })
    .join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "<channel>",
    "<title>Vespara</title>",
    `<link>${escapeXml(base)}/</link>`,
    "<description>Latest posts from the Vespara community</description>",
    "<language>en</language>",
    items,
    "</channel>",
    "</rss>",
  ].join("\n");
}
