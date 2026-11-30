const SUFFIX_BYTES = 3; // 6 hex chars
const MAX_BASE_LENGTH = 32 - 1 - SUFFIX_BYTES * 2; // DB limit minus "_" and suffix

function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // drop accents split off by NFKD: "é" -> "e"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MAX_BASE_LENGTH)
    .replace(/_+$/, "");
}

/**
 * Initial handle for a new account; the user can change it later.
 * shortcut: no uniqueness pre-check — a suffix collision (1 in 16.7M per base)
 * makes sign-up fail on the UNIQUE constraint; add a retry if that ever shows up.
 */
export function generateUsername(name: string, email: string): string {
  const base = slugify(name) || slugify(email.split("@")[0] ?? "") || "user";
  const suffix = Array.from(
    crypto.getRandomValues(new Uint8Array(SUFFIX_BYTES)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  return `${base}_${suffix}`;
}
