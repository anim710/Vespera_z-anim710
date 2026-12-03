import { describe, expect, it } from "vitest";
import { parseFeed } from "./parse";

// Trimmed copies of the shapes the real feeds use.
const RSS = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>Example</title>
  <item>
    <title>Bayer&#x27;s &amp; the &#8216;bees&#8217;</title>
    <link>https://news.example/1</link>
    <pubDate>Thu, 03 Dec 2026 14:43:06 +0000</pubDate>
  </item>
  <item>
    <title><![CDATA[Markets rally & close high]]></title>
    <link>https://news.example/2</link>
    <pubDate>Thu, 03 Dec 26 22:20:23 +0600</pubDate>
  </item>
</channel></rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title type="html"><![CDATA[Xbox’s next game]]></title>
    <link rel="alternate" type="text/html" href="https://verge.example/a" />
    <updated>2026-12-03T11:51:59-05:00</updated>
    <published>2026-12-03T12:05:00-05:00</published>
  </entry>
</feed>`;

describe("parseFeed", () => {
  it("reads RSS items and decodes entities", () => {
    expect(parseFeed(RSS, "Example")).toEqual([
      {
        title: "Bayer's & the ‘bees’",
        url: "https://news.example/1",
        source: "Example",
        publishedAt: new Date("2026-12-03T14:43:06Z"),
      },
      {
        title: "Markets rally & close high",
        url: "https://news.example/2",
        source: "Example",
        publishedAt: new Date("2026-12-03T16:20:23Z"),
      },
    ]);
  });

  it("reads Atom entries", () => {
    expect(parseFeed(ATOM, "Verge")).toEqual([
      {
        title: "Xbox’s next game",
        url: "https://verge.example/a",
        source: "Verge",
        publishedAt: new Date("2026-12-03T17:05:00Z"),
      },
    ]);
  });

  it("takes the text of a title that holds raw HTML", () => {
    const xml = `<rss><channel><item>
      <title><a href="/x" hreflang="en">Four sentenced &amp; jailed</a></title>
      <link>https://star.example/x</link>
      <pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate>
    </item></channel></rss>`;
    expect(parseFeed(xml, "Star")[0]?.title).toBe("Four sentenced & jailed");
  });

  it("drops items with unsafe links, no title or no date", () => {
    const xml = `<rss><channel>
      <item><title>Script</title><link>javascript:alert(1)</link>
        <pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate></item>
      <item><title>Relative</title><link>/local</link>
        <pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate></item>
      <item><title></title><link>https://a.example/</link>
        <pubDate>Thu, 03 Dec 2026 10:00:00 +0000</pubDate></item>
      <item><title>Undated</title><link>https://a.example/</link></item>
    </channel></rss>`;
    expect(parseFeed(xml, "Bad")).toEqual([]);
  });

  it("returns nothing for documents that are not feeds", () => {
    expect(parseFeed("<html><body>Blocked</body></html>", "X")).toEqual([]);
    expect(parseFeed("not xml at all <<<", "X")).toEqual([]);
  });
});
