"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { Field, FormMessage } from "./field";

export function SignInForm({ githubEnabled }: { githubEnabled: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [unverifiedEmail, setUnverifiedEmail] = useState<string>();
  const [resent, setResent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    setPending(true);
    setError(undefined);
    setUnverifiedEmail(undefined);
    const { error } = await authClient.signIn.email({
      email,
      password: String(form.get("password")),
    });
    setPending(false);
    if (!error) {
      router.push("/");
      router.refresh();
      return;
    }
    if (error.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(email);
    setError(error.message ?? "Sign-in failed. Please try again.");
  }

  async function resendVerification() {
    if (!unverifiedEmail) return;
    const { error } = await authClient.sendVerificationEmail({
      email: unverifiedEmail,
      callbackURL: "/",
    });
    if (error) setError(error.message ?? "Could not resend the email.");
    else setResent(true);
  }

  return (
    <div className="grid gap-6">
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
        />
        {error && <FormMessage tone="error">{error}</FormMessage>}
        {unverifiedEmail &&
          (resent ? (
            <FormMessage tone="success">
              Verification email sent. Check your inbox.
            </FormMessage>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={resendVerification}
            >
              Resend verification email
            </Button>
          ))}
        <Button type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      {githubEnabled && (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            authClient.signIn.social({ provider: "github", callbackURL: "/" })
          }
        >
          Continue with GitHub
        </Button>
      )}
      <div className="flex justify-between text-sm text-muted-foreground">
        <Link href="/forgot-password" className="underline">
          Forgot password?
        </Link>
        <Link href="/sign-up" className="underline">
          Create an account
        </Link>
      </div>
    </div>
  );
}
