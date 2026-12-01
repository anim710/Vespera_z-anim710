import { z } from "zod";

/** Trimmed text where an empty string means "not set" (stored as NULL). */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

export const profileInputSchema = z.strictObject({
  name: z.string().trim().min(1, "Name is required").max(80),
  bio: optionalText(300, "Bio is at most 300 characters"),
  website: optionalText(200, "Link is at most 200 characters").pipe(
    // Web links only: no javascript:, data: or other schemes on public profiles.
    z.url({ protocol: /^https?$/, message: "Use an http(s) link" }).nullable(),
  ),
});

export type ProfileInput = z.output<typeof profileInputSchema>;
