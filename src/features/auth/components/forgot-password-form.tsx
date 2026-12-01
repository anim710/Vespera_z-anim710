"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Turnstile, turnstileSiteKey } from "@/components/turnstile";
import { authClient } from "@/lib/auth-client";
import { Field, FormMessage } from "./field";

export function ForgotPasswordForm() {
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Tokens are single-use: remount the widget after each failed attempt.
  const [attempt, setAttempt] = useState(0);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    const { error } = await authClient.requestPasswordReset({
      email: String(form.get("email")),
      redirectTo: "/reset-password",
      fetchOptions: {
        headers: captchaToken ? { "x-captcha-response": captchaToken } : {},
      },
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Something went wrong. Try again.");
      setCaptchaToken(null);
      setAttempt((n) => n + 1);
    } else setSent(true);
  }

  if (sent) {
    // Same message whether or not the account exists, so emails can't be probed.
    return (
      <FormMessage tone="success">
        If an account exists for that email, we sent a link to reset your
        password.
      </FormMessage>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Turnstile key={attempt} onToken={setCaptchaToken} />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        type="submit"
        disabled={pending || (Boolean(turnstileSiteKey) && !captchaToken)}
      >
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
