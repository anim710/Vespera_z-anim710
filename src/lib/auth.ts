import { createAuth } from "@/features/auth/auth";
import {
  configuredSocialProviders,
  SOCIAL_PROVIDERS,
} from "@/features/auth/providers";
import { getDb } from "@/lib/db";
import { createEmailSender } from "@/lib/email";
import { parseEnv } from "@/lib/env";

const env = parseEnv(process.env);

const configured = configuredSocialProviders(env);
export const socialProviderIds = SOCIAL_PROVIDERS.filter(
  ({ id }) => id in configured,
).map(({ id }) => id);

export const auth = createAuth({
  db: getDb(),
  env,
  sendEmail: createEmailSender(env),
});
