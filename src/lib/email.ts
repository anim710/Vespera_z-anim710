import type { Env } from "@/lib/env";

export type EmailMessage = { to: string; subject: string; text: string };
export type SendEmail = (message: EmailMessage) => Promise<void>;

/**
 * shortcut: dev (or EMAIL_TRANSPORT=console) prints emails to the server console;
 * production otherwise refuses to send, so sign-up fails loudly instead of
 * silently. Replace with Resend before launch.
 */
export function createEmailSender(env: Env): SendEmail {
  if (env.NODE_ENV === "production" && env.EMAIL_TRANSPORT !== "console") {
    return async () => {
      throw new Error("Email delivery is not configured (Resend not set up)");
    };
  }
  return async ({ to, subject, text }) => {
    console.info(`[dev email] to=${to} subject="${subject}"\n${text}`);
  };
}
