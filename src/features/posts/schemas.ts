import { z } from "zod";
import { POST_SECTIONS } from "./sections";

export const MAX_TAGS = 4;

/** "Next.js" -> "nextjs": tags are lowercase alphanumeric, matching tags_name_format. */
export function normalizeTag(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeTags(raw: string[]): string[] {
  return [...new Set(raw.map(normalizeTag).filter(Boolean))];
}

export const postInputSchema = z.strictObject({
  // Absent leaves the section as is; new posts default to "article" in the DB.
  section: z.enum(POST_SECTIONS, "Pick a section").optional(),
  // Series name: "" removes the post from its series; absent leaves it as is.
  series: z
    .string()
    .trim()
    .max(100, "Series names are at most 100 characters")
    .optional(),
  // Cover image public id: "" removes the cover; absent leaves it as is.
  coverImageId: z.string().trim().max(200).optional(),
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
