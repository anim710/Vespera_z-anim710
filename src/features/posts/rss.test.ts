import { describe, expect, it } from "vitest";
import { buildRssFeed } from "./rss";

const post = {
  title: 'Hello <World> & "friends"',
  slug: "hello-world-ab12",
  excerpt: "Uses <script>alert('x')</script> & more",
  publishedAt: new Date("2026-11-30T12:00:00Z"),
  author: { username: "ann_x1", name: "Ann & Co" },
  tags: ["javascript"],
};

describe("buildRssFeed", () => {
  const xml = buildRssFeed({ siteUrl: "https://vespara.dev", posts: [post] });

  it("produces an RSS 2.0 channel with absolute links", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0" xmlns:dc=');
    expect(xml).toContain("<link>https://vespara.dev/</link>");
    expect(xml).toContain(
      "<link>https://vespara.dev/ann_x1/hello-world-ab12</link>",
    );
    expect(xml).toContain(
      '<guid isPermaLink="true">https://vespara.dev/ann_x1/hello-world-ab12</guid>',
    );
  });

  it("escapes every user-controlled field", () => {
    expect(xml).toContain(
      "<title>Hello &lt;World&gt; &amp; &quot;friends&quot;</title>",
    );
    expect(xml).toContain(
      "<description>Uses &lt;script&gt;alert(&apos;x&apos;)&lt;/script&gt; &amp; more</description>",
    );
    expect(xml).not.toContain("<script>");
    expect(xml).toContain("<category>javascript</category>");
  });

  it("uses RFC 822 dates", () => {
    expect(xml).toContain("<pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate>");
  });

  it("does not double the slash when the site URL ends with one", () => {
    const withSlash = buildRssFeed({
      siteUrl: "https://vespara.dev/",
      posts: [post],
    });
    expect(withSlash).toContain(
      "<link>https://vespara.dev/ann_x1/hello-world-ab12</link>",
    );
  });
});
