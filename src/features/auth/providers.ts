import type { Env } from "@/lib/env";

/** Social sign-in options; each turns on once its *_CLIENT_ID/SECRET are set. */
export const SOCIAL_PROVIDERS = [
  { id: "google", label: "Google", envPrefix: "GOOGLE" },
  { id: "github", label: "GitHub", envPrefix: "GITHUB" },
  { id: "linkedin", label: "LinkedIn", envPrefix: "LINKEDIN" },
  { id: "facebook", label: "Facebook", envPrefix: "FACEBOOK" },
  // Better Auth still calls X "twitter" (callback path /api/auth/callback/twitter).
  { id: "twitter", label: "X", envPrefix: "X" },
] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDERS)[number]["id"];

type ProviderKeys = { clientId: string; clientSecret: string };

export function configuredSocialProviders(
  env: Env,
): Partial<Record<SocialProviderId, ProviderKeys>> {
  return Object.fromEntries(
    SOCIAL_PROVIDERS.flatMap(({ id, envPrefix }) => {
      const clientId = env[`${envPrefix}_CLIENT_ID`];
      const clientSecret = env[`${envPrefix}_CLIENT_SECRET`];
      return clientId && clientSecret ? [[id, { clientId, clientSecret }]] : [];
    }),
  );
}

/** Message for the ?error= code Better Auth adds when a social sign-in fails. */
export function socialSignInError(code: string) {
  // Raised when the provider can't vouch for the email (e.g. Facebook), so we refuse to merge.
  if (code === "account_not_linked") {
    return "That email already has a Vespara account. Sign in with your email and password instead.";
  }
  return "Sign-in with that account didn't work. Please try again.";
}
