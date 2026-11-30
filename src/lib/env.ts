import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GITHUB_CLIENT_ID: z.string().min(1).optional(),
    GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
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

/** Validates config; the error lists bad variable names, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
