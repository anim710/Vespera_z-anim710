import { z } from "zod";

/** Position of the last post on a feed page; the next page starts after it. */
export type FeedCursor = { publishedAt: Date; id: string };

const MAX_CURSOR_LENGTH = 200;

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export function encodeCursor({ publishedAt, id }: FeedCursor): string {
  return Buffer.from(`${publishedAt.toISOString()}|${id}`).toString(
    "base64url",
  );
}

/** Cursors come from the URL: anything malformed means "start from the top". */
export function decodeCursor(value: string): FeedCursor | null {
  if (!value || value.length > MAX_CURSOR_LENGTH) return null;
  const parts = Buffer.from(value, "base64url").toString("utf8").split("|");
  const parsed = cursorSchema.safeParse(parts);
  if (!parsed.success) return null;
  const [publishedAt, id] = parsed.data;
  return { publishedAt: new Date(publishedAt), id };
}
