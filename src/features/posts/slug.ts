const SUFFIX_LENGTH = 4;
const MAX_BASE_LENGTH = 100 - 1 - SUFFIX_LENGTH; // DB limit minus "-" and suffix
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function randomSuffix(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(SUFFIX_LENGTH)),
    (b) => ALPHABET[b % ALPHABET.length],
  ).join("");
}

/**
 * URL slug for a new post, e.g. "hello-world-x7k2". The suffix keeps slugs
 * unique per author without a lookup; UNIQUE(author_id, slug) is the backstop.
 */
export function generatePostSlug(title: string): string {
  const base =
    title
      .normalize("NFKD")
      .replace(/\p{M}/gu, "") // drop accents split off by NFKD: "é" -> "e"
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, MAX_BASE_LENGTH)
      .replace(/-+$/, "") || "post";
  return `${base}-${randomSuffix()}`;
}
