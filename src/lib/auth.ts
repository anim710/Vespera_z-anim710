import { createAuth } from "@/features/auth/auth";
import { getDb } from "@/lib/db";
import { createEmailSender } from "@/lib/email";
import { parseEnv } from "@/lib/env";

const env = parseEnv(process.env);

export const githubEnabled = Boolean(env.GITHUB_CLIENT_ID);

export const auth = createAuth({
  db: getDb(),
  env,
  sendEmail: createEmailSender(env),
});
