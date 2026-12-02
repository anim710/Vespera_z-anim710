"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { SOCIAL_PROVIDERS, type SocialProviderId } from "../providers";
import { FormMessage } from "./field";

/** One button per configured provider; OAuth failures come back to /sign-in?error=. */
export function SocialSignIn({ providers }: { providers: SocialProviderId[] }) {
  const [error, setError] = useState<string>();
  if (providers.length === 0) return null;

  async function signIn(provider: SocialProviderId) {
    setError(undefined);
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL: "/",
      errorCallbackURL: "/sign-in",
    });
    if (error) setError(error.message ?? "Could not start sign-in.");
  }

  return (
    <div className="grid gap-2">
      <p className="text-center text-sm text-muted-foreground">
        or continue with
      </p>
      {SOCIAL_PROVIDERS.filter(({ id }) => providers.includes(id)).map(
        ({ id, label }) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            onClick={() => signIn(id)}
          >
            Continue with {label}
          </Button>
        ),
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  );
}
