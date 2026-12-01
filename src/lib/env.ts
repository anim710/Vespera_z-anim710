import { z } from "zod";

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
    // Opt-in for production builds without a real mailer (e2e tests, previews).
    EMAIL_TRANSPORT: z.enum(["console"]).optional(),
  })
  .superRefine((env, ctx) => {
    if (!env.GITHUB_CLIENT_ID !== !env.GITHUB_CLIENT_SECRET) {
      const missing = env.GITHUB_CLIENT_ID
        ? "GITHUB_CLIENT_SECRET"
        : "GITHUB_CLIENT_ID";
      ctx.addIssue({
        code: "custom",
        path: [missing],
        message:
          "GitHub OAuth needs both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET",
      });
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
  const result = envSchema.safeParse(withVercelUrl(source));
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
