import { type Headline, parseFeed } from "./parse";

export type NewsSource = { name: string; url: string };

/**
 * Loads every source at once and merges their newest headlines.
 * A source that fails or sends no usable items is logged and left out, so
 * one slow or broken site never blanks the whole list.
 */
export async function collectHeadlines(
  sources: readonly NewsSource[],
  load: (url: string) => Promise<string>,
  perSource: number,
): Promise<Headline[]> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const headlines = parseFeed(await load(source.url), source.name);
      if (headlines.length === 0) throw new Error("no usable items");
      return headlines
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
        .slice(0, perSource);
    }),
  );
  return results
    .flatMap((result, i) => {
      if (result.status === "fulfilled") return result.value;
      console.warn("news feed failed", {
        source: sources[i]?.name,
        error: String(result.reason),
      });
      return [];
    })
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}
