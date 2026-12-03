import { cacheLife } from "next/cache";
import { parseEnv } from "@/lib/env";
import { collectHeadlines, type NewsSource } from "./collect";
import type { Headline } from "./parse";

export const NEWS_SOURCES: readonly NewsSource[] = [
  { name: "BBC", url: "https://feeds.bbci.co.uk/news/rss.xml" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "The Guardian", url: "https://www.theguardian.com/world/rss" },
  { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
  // news.ycombinator.com/rss answers server-side fetch with HTTP 419; this
  // mirror serves the same front page.
  { name: "Hacker News", url: "https://hnrss.org/frontpage" },
  {
    name: "The Daily Star",
    url: "https://www.thedailystar.net/top-news/rss.xml",
  },
  { name: "Prothom Alo", url: "https://en.prothomalo.com/feed/" },
];

const PER_SOURCE = 3;
const FETCH_TIMEOUT_MS = 5_000;

async function load(url: string): Promise<string> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Vespara news reader)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** The newest outside headlines, fetched at most once an hour. */
export async function getHeadlines(): Promise<Headline[]> {
  "use cache";
  cacheLife("hours");
  if (parseEnv(process.env).NEWS_FEEDS === "off") return [];
  return collectHeadlines(NEWS_SOURCES, load, PER_SOURCE);
}
