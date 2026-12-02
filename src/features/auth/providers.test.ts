import { describe, expect, it } from "vitest";
import type { Env } from "@/lib/env";
import { configuredSocialProviders, socialSignInError } from "./providers";

const base = {} as Env;

describe("configuredSocialProviders", () => {
  it("returns nothing when no provider keys are set", () => {
    expect(configuredSocialProviders(base)).toEqual({});
  });

  it("includes only providers with both a client id and secret", () => {
    const env = {
      ...base,
      GOOGLE_CLIENT_ID: "g-id",
      GOOGLE_CLIENT_SECRET: "g-secret",
      FACEBOOK_CLIENT_ID: "f-id",
    } as Env;
    expect(configuredSocialProviders(env)).toEqual({
      google: { clientId: "g-id", clientSecret: "g-secret" },
    });
  });

  it("maps the X_ keys to Better Auth's twitter provider", () => {
    const env = { ...base, X_CLIENT_ID: "x", X_CLIENT_SECRET: "s" } as Env;
    expect(configuredSocialProviders(env)).toEqual({
      twitter: { clientId: "x", clientSecret: "s" },
    });
  });
});

describe("socialSignInError", () => {
  it("explains an email that already has a password account", () => {
    expect(socialSignInError("account_not_linked")).toMatch(/password/);
  });

  it("falls back to a generic message for other codes", () => {
    expect(socialSignInError("anything_else")).toMatch(/try again/);
  });
});
