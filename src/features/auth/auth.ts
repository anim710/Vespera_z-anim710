import { hash, verify } from "@node-rs/argon2";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { captcha } from "better-auth/plugins/captcha";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  accounts,
  rateLimits,
  sessions,
  users,
  verifications,
} from "@/db/schema";
import type { SendEmail } from "@/lib/email";
import type { Env } from "@/lib/env";
import { uuidv7 } from "@/lib/id";
import { configuredSocialProviders } from "./providers";
import { generateUsername } from "./username";

type AuthDeps = { db: PostgresJsDatabase; env: Env; sendEmail: SendEmail };

export function createAuth({ db, env, sendEmail }: AuthDeps) {
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    // Sign-in stays captcha-free; it already has a tight rate limit.
    plugins: env.TURNSTILE_SECRET_KEY
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: env.TURNSTILE_SECRET_KEY,
            endpoints: ["/sign-up/email", "/request-password-reset"],
          }),
        ]
      : [],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    advanced: {
      database: { generateId: () => uuidv7() },
      // Vercel overwrites these with the real client IP, so clients can't spoof them.
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    // Stored in Postgres so limits hold across serverless instances (prod only).
    rateLimit: {
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 3600, max: 5 },
        "/request-password-reset": { window: 3600, max: 3 },
        "/send-verification-email": { window: 3600, max: 3 },
      },
    },
    emailAndPassword: {
      enabled: true,
      // shortcut: no real mailer yet, so new users sign in straight away; turn
      // back on (and sendOnSignUp) once Resend is set up.
      requireEmailVerification: false,
      password: {
        hash: (password) => hash(password),
        verify: ({ hash: stored, password }) => verify(stored, password),
      },
      sendResetPassword: ({ user, url }) =>
        sendEmail({
          to: user.email,
          subject: "Reset your Vespara password",
          text: `Reset your password: ${url}`,
        }),
    },
    emailVerification: {
      sendOnSignUp: false,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        sendEmail({
          to: user.email,
          subject: "Verify your Vespara email",
          text: `Confirm your email address: ${url}`,
        }),
    },
    // Linking to an existing account needs a provider-verified email (Better Auth default).
    socialProviders: configuredSocialProviders(env),
    account: { encryptOAuthTokens: true },
    user: {
      // input: false — only the server sets these, never the sign-up request.
      additionalFields: {
        username: { type: "string", required: false, input: false },
        role: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "author",
        },
        status: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "active",
        },
      },
    },
    databaseHooks: {
      // Every sign-in path (password, OAuth, post-verification) creates a session.
      session: {
        create: {
          before: async (session) => {
            const [user] = await db
              .select({ status: users.status })
              .from(users)
              .where(eq(users.id, session.userId));
            if (user?.status === "banned") {
              throw new APIError("FORBIDDEN", {
                message: "This account has been suspended",
              });
            }
          },
        },
      },
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              username: generateUsername(user.name, user.email),
            },
          }),
        },
      },
    },
  });
}
