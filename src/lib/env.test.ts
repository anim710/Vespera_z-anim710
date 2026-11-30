import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://vespara:vespara@localhost:5432/vespara",
};

describe("parseEnv", () => {
  it("returns typed config when all required variables are present", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("defaults NODE_ENV to development", () => {
    expect(parseEnv({ DATABASE_URL: valid.DATABASE_URL }).NODE_ENV).toBe(
      "development",
    );
  });

  it("throws naming the variable when DATABASE_URL is missing", () => {
    expect(() => parseEnv({ NODE_ENV: "test" })).toThrow(/DATABASE_URL/);
  });

  it("rejects a DATABASE_URL that is not a URL without echoing its value", () => {
    const secretish = "not-a-url-s3cr3t";
    expect(() => parseEnv({ DATABASE_URL: secretish })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ DATABASE_URL: secretish })).not.toThrow(
      new RegExp(secretish),
    );
  });
});
