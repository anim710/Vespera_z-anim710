import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailSender } from "./email";
import { type Env, parseEnv } from "./env";

const base = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};
const env = (overrides: Record<string, string>): Env =>
  parseEnv({ ...base, ...overrides });
const message = { to: "a@example.com", subject: "Hi", text: "Link: https://x" };

afterEach(() => vi.restoreAllMocks());

describe("createEmailSender", () => {
  it("prints emails to the console in development", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await createEmailSender(env({ NODE_ENV: "development" }))(message);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("a@example.com"));
  });

  it("refuses to send in production unless a transport is configured", async () => {
    await expect(
      createEmailSender(env({ NODE_ENV: "production" }))(message),
    ).rejects.toThrow(/not configured/);
  });

  it("prints in production only with an explicit EMAIL_TRANSPORT=console", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await createEmailSender(
      env({ NODE_ENV: "production", EMAIL_TRANSPORT: "console" }),
    )(message);
    expect(log).toHaveBeenCalledOnce();
  });

  it("rejects unknown transports at startup", () => {
    expect(() => env({ EMAIL_TRANSPORT: "carrier-pigeon" })).toThrow(
      /EMAIL_TRANSPORT/,
    );
  });
});
