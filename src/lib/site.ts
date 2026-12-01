import { parseEnv } from "@/lib/env";

/** Public origin, no trailing slash. Better Auth's base URL is the same origin. */
export const siteUrl = parseEnv(process.env).BETTER_AUTH_URL.replace(
  /\/+$/,
  "",
);

// shortcut: temporary inbox chosen by the owner; swap for a permanent
// address (e.g. on the site domain) later. Shown on /privacy and /terms.
export const CONTACT_EMAIL = "dummyzahid5@gmail.com";
