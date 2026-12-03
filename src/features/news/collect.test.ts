import { describe, expect, it, vi } from "vitest";
import { collectHeadlines } from "./collect";

function rss(...items: [title: string, iso: string][]) {
  return `<rss><channel>${items
    .map(
      ([title, iso], i) =>
        `<item><title>${title}</title><link>https://n.example/${title}/${i}</link><pubDate>${new Date(iso).toUTCString()}</pubDate></item>`,
    )
    .join("")}</channel></rss>`;
}

const SOURCES = [
  { name: "A", url: "https://a.example/rss" },
  { name: "B", url: "https://b.example/rss" },
  { name: "Down", url: "https://down.example/rss" },
];

describe("collectHeadlines", () => {
  it("merges sources newest first, caps each source, skips failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const feeds: Record<string, string> = {
      "https://a.example/rss": rss(
        ["a1", "2026-12-03T10:00:00Z"],
        ["a2", "2026-12-03T08:00:00Z"],
        ["a3", "2026-12-03T06:00:00Z"],
      ),
      "https://b.example/rss": rss(["b1", "2026-12-03T09:00:00Z"]),
    };
    const load = async (url: string) => {
      const body = feeds[url];
      if (!body) throw new Error("connect ECONNREFUSED");
      return body;
    };

    const headlines = await collectHeadlines(SOURCES, load, 2);

    expect(headlines.map((h) => `${h.source}:${h.title}`)).toEqual([
      "A:a1",
      "B:b1",
      "A:a2",
    ]);
    expect(warn).toHaveBeenCalledWith(
      "news feed failed",
      expect.objectContaining({ source: "Down" }),
    );
    warn.mockRestore();
  });
});
