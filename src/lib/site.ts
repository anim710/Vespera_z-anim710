import { parseEnv } from "@/lib/env";

/** Public origin, no trailing slash. Better Auth's base URL is the same origin. */
export const siteUrl = parseEnv(process.env).BETTER_AUTH_URL.replace(
  /\/+$/,
  "",
);

// shortcut: placeholder until the owner picks a public contact address;
// replace before launch (shown on /privacy and /terms).
export const CONTACT_EMAIL = "privacy@example.com";
