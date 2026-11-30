import { z } from "zod";

export const MAX_TAGS = 4;

/** "Next.js" -> "nextjs": tags are lowercase alphanumeric, matching tags_name_format. */
function normalizeTags(raw: string[]): string[] {
  const names = raw.map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return [...new Set(names.filter(Boolean))];
}

export const postInputSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(150),
  contentMd: z.string().max(100_000, "Post is too long"),
  tags: z
    .array(z.string().max(50))
    .max(20)
    .default([])
    .transform(normalizeTags)
    .pipe(
      z
        .array(z.string().max(30, "Tags are at most 30 characters"))
        .max(MAX_TAGS, `Use at most ${MAX_TAGS} tags`),
    ),
});

export type PostInput = z.output<typeof postInputSchema>;

export const postIdSchema = z.uuid();
