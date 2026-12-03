import { XMLParser } from "fast-xml-parser";

export type Headline = {
  title: string;
  url: string;
  source: string;
  publishedAt: Date;
};

const ATTR = "@_";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: ATTR,
  // Titles stay text: "2026" must not become a number.
  parseTagValue: false,
  // Feeds use HTML entities (&#x27;, &nbsp;) that XML parsing alone leaves as-is.
  htmlEntities: true,
  isArray: (name) => name === "item" || name === "entry" || name === "link",
});

type XmlNode = Record<string, unknown>;

function isNode(value: unknown): value is XmlNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** An element's text, including text inside stray HTML tags (one feed sends <a> in titles). */
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  if (!isNode(value)) return "";
  return Object.entries(value)
    .filter(([key]) => !key.startsWith(ATTR))
    .map(([, child]) => textOf(child))
    .join(" ");
}

/** RSS <link>text</link>, or the Atom <link rel="alternate" href>. */
function linkOf(value: unknown): string {
  const links: unknown[] = Array.isArray(value) ? value : [value];
  for (const link of links) {
    if (typeof link === "string") return link.trim();
    if (isNode(link) && (link[`${ATTR}rel`] ?? "alternate") === "alternate") {
      const href = link[`${ATTR}href`];
      return typeof href === "string" ? href : "";
    }
  }
  return "";
}

/** Feed content is untrusted: only absolute http(s) links reach the page. */
function safeUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function entriesOf(doc: unknown): unknown[] {
  if (!isNode(doc)) return [];
  const channel = isNode(doc.rss) ? doc.rss.channel : undefined;
  const entries = isNode(channel)
    ? channel.item
    : isNode(doc.feed)
      ? doc.feed.entry
      : undefined;
  return Array.isArray(entries) ? entries : [];
}

/** Headlines from an RSS 2.0 or Atom document; anything else gives none. */
export function parseFeed(xml: string, source: string): Headline[] {
  let doc: unknown;
  try {
    doc = parser.parse(xml);
  } catch {
    return []; // The caller logs sources that yield nothing.
  }
  return entriesOf(doc).flatMap((entry) => {
    if (!isNode(entry)) return [];
    const title = textOf(entry.title).replace(/\s+/g, " ").trim();
    const url = safeUrl(linkOf(entry.link));
    const publishedAt = new Date(
      textOf(entry.pubDate ?? entry.published ?? entry.updated),
    );
    if (!title || !url || Number.isNaN(publishedAt.getTime())) return [];
    return [{ title, url, source, publishedAt }];
  });
}
