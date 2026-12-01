import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://vespara:vespara@localhost:5432/vespara",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("returns typed config when all required variables are present", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("defaults NODE_ENV to development", () => {
    expect(parseEnv({ ...valid, NODE_ENV: undefined }).NODE_ENV).toBe(
      "development",
    );
  });

  it("throws naming the variable when DATABASE_URL is missing", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: undefined })).toThrow(
      /DATABASE_URL/,
    );
  });

  it("rejects a DATABASE_URL that is not a URL without echoing its value", () => {
    const secretish = "not-a-url-s3cr3t";
    const env = { ...valid, DATABASE_URL: secretish };
    expect(() => parseEnv(env)).toThrow(/DATABASE_URL/);
    expect(() => parseEnv(env)).not.toThrow(new RegExp(secretish));
  });

  it("rejects a BETTER_AUTH_SECRET shorter than 32 characters", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "short" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it("accepts GitHub OAuth only as a complete id + secret pair", () => {
    const pair = { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret" };
    expect(parseEnv({ ...valid, ...pair })).toMatchObject(pair);
    expect(() => parseEnv({ ...valid, GITHUB_CLIENT_ID: "id" })).toThrow(
      /GITHUB_CLIENT_SECRET/,
    );
  });
});

describe("parseEnv with empty values", () => {
  it("treats an empty variable as unset, so an integration can be switched off", () => {
    const env = parseEnv({
      ...valid,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
    });
    expect(env.TURNSTILE_SECRET_KEY).toBeUndefined();
  });
});

describe("parseEnv on Vercel", () => {
  const withoutUrl = { ...valid, BETTER_AUTH_URL: undefined };

  it("prefers an explicit BETTER_AUTH_URL", () => {
    expect(
      parseEnv({ ...valid, VERCEL_ENV: "preview", VERCEL_URL: "x.vercel.app" })
        .BETTER_AUTH_URL,
    ).toBe(valid.BETTER_AUTH_URL);
  });

  it("uses the production domain on production deploys", () => {
    const env = parseEnv({
      ...withoutUrl,
      VERCEL_ENV: "production",
      VERCEL_URL: "vespara-abc123.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "vespara.vercel.app",
    });
    expect(env.BETTER_AUTH_URL).toBe("https://vespara.vercel.app");
  });

  it("uses the deployment's own URL on preview deploys", () => {
    const env = parseEnv({
      ...withoutUrl,
      VERCEL_ENV: "preview",
      VERCEL_URL: "vespara-git-feat-x.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "vespara.vercel.app",
    });
    expect(env.BETTER_AUTH_URL).toBe("https://vespara-git-feat-x.vercel.app");
  });

  it("still requires BETTER_AUTH_URL off Vercel", () => {
    expect(() => parseEnv(withoutUrl)).toThrow(/BETTER_AUTH_URL/);
  });
});

describe("parseEnv optional integrations", () => {
  const cloudinary = {
    CLOUDINARY_CLOUD_NAME: "demo",
    CLOUDINARY_API_KEY: "123",
    CLOUDINARY_API_SECRET: "secret",
  };
  const turnstile = {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
    TURNSTILE_SECRET_KEY: "secret",
  };

  it("accepts complete Cloudinary and Turnstile settings", () => {
    expect(parseEnv({ ...valid, ...cloudinary, ...turnstile })).toMatchObject({
      ...cloudinary,
      ...turnstile,
    });
  });

  it("rejects a partial Cloudinary or Turnstile setup, naming what's missing", () => {
    expect(() =>
      parseEnv({ ...valid, ...cloudinary, CLOUDINARY_API_SECRET: undefined }),
    ).toThrow(/CLOUDINARY_API_SECRET/);
    expect(() =>
      parseEnv({ ...valid, NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site" }),
    ).toThrow(/TURNSTILE_SECRET_KEY/);
  });
});
