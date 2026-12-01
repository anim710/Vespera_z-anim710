"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Turnstile, turnstileSiteKey } from "@/components/turnstile";
import { authClient } from "@/lib/auth-client";
import { Field, FormMessage } from "./field";

export function SignUpForm() {
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const [pending, setPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Tokens are single-use: remount the widget after each failed attempt.
  const [attempt, setAttempt] = useState(0);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    setPending(true);
    setError(undefined);
    const { error } = await authClient.signUp.email({
      name: String(form.get("name")),
      email,
      password: String(form.get("password")),
      callbackURL: "/",
      fetchOptions: {
        headers: captchaToken ? { "x-captcha-response": captchaToken } : {},
      },
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Sign-up failed. Please try again.");
      setCaptchaToken(null);
      setAttempt((n) => n + 1);
    } else setSentTo(email);
  }

  if (sentTo) {
    return (
      <FormMessage tone="success">
        Check your inbox: we sent a verification link to <b>{sentTo}</b>. Open
        it to finish creating your account.
      </FormMessage>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Field label="Name" name="name" autoComplete="name" maxLength={80} />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
      />
      <Turnstile key={attempt} onToken={setCaptchaToken} />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        type="submit"
        disabled={pending || (Boolean(turnstileSiteKey) && !captchaToken)}
      >
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
