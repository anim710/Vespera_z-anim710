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
