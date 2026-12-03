import { z } from "zod";

const INTEGRATIONS = [
  ["GitHub OAuth", ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"]],
  ["Google OAuth", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]],
  ["LinkedIn OAuth", ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"]],
  ["Facebook OAuth", ["FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET"]],
  ["X OAuth", ["X_CLIENT_ID", "X_CLIENT_SECRET"]],
  [
    "Cloudinary",
    ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
  ],
  ["Turnstile", ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]],
] as const;

/** Also used alone by drizzle-kit, which needs nothing else. */
export const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GITHUB_CLIENT_ID: z.string().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    LINKEDIN_CLIENT_ID: z.string().min(1).optional(),
    LINKEDIN_CLIENT_SECRET: z.string().min(1).optional(),
    FACEBOOK_CLIENT_ID: z.string().min(1).optional(),
    FACEBOOK_CLIENT_SECRET: z.string().min(1).optional(),
    X_CLIENT_ID: z.string().min(1).optional(),
    X_CLIENT_SECRET: z.string().min(1).optional(),
    // Opt-in for production builds without a real mailer (e2e tests, previews).
    EMAIL_TRANSPORT: z.enum(["console"]).optional(),
    // Switches off outside news headlines (e2e tests never reach real sites).
    NEWS_FEEDS: z.enum(["off"]).optional(),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    // Optional integrations: set every variable of a group, or none of them.
    for (const [name, keys] of INTEGRATIONS) {
      const set = keys.filter((key) => env[key]);
      if (set.length === 0 || set.length === keys.length) continue;
      for (const key of keys.filter((k) => !env[k])) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${name} needs all of: ${keys.join(", ")}`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Vercel gives every preview its own URL, so a fixed BETTER_AUTH_URL can't fit
 * them all. When unset, use the URL Vercel exposes for this deployment.
 */
function withVercelUrl(source: Record<string, string | undefined>) {
  if (source.BETTER_AUTH_URL || !source.VERCEL_ENV) return source;
  const host =
    source.VERCEL_ENV === "production"
      ? source.VERCEL_PROJECT_PRODUCTION_URL
      : source.VERCEL_URL;
  return host ? { ...source, BETTER_AUTH_URL: `https://${host}` } : source;
}

/** Validates config; the error lists bad variable names, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // Empty means unset, so a blank variable can switch an integration off.
  const set = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== ""),
  );
  const result = envSchema.safeParse(withVercelUrl(set));
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
