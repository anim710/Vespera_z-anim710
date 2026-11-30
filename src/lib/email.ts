import type { Env } from "@/lib/env";

export type EmailMessage = { to: string; subject: string; text: string };
export type SendEmail = (message: EmailMessage) => Promise<void>;

/**
 * shortcut: dev prints emails to the server console and production refuses to
 * send, so sign-up fails loudly instead of silently; replace with Resend before launch.
 */
export function createEmailSender(env: Env): SendEmail {
  if (env.NODE_ENV === "production") {
    return async () => {
      throw new Error("Email delivery is not configured (Resend not set up)");
    };
  }
  return async ({ to, subject, text }) => {
    console.info(`[dev email] to=${to} subject="${subject}"\n${text}`);
  };
}
