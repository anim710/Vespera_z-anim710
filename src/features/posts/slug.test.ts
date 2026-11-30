import { describe, expect, it } from "vitest";
import { generatePostSlug } from "./slug";

// Mirrors the posts_slug_format CHECK constraint.
const DB_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe("generatePostSlug", () => {
  it("turns the title into kebab-case words plus a random suffix", () => {
    expect(generatePostSlug("Hello, World! Next.js 16")).toMatch(
      /^hello-world-next-js-16-[a-z0-9]{4}$/,
    );
  });

  it("transliterates accents and drops other scripts", () => {
    expect(generatePostSlug("Café crème")).toMatch(/^cafe-creme-[a-z0-9]{4}$/);
  });

  it("falls back to 'post' when the title has no usable characters", () => {
    expect(generatePostSlug("日本語")).toMatch(/^post-[a-z0-9]{4}$/);
  });

  it("always satisfies the database format and 100-char limit", () => {
    for (const title of ["x".repeat(300), "--a--b--", "  ", "A-".repeat(80)]) {
      const slug = generatePostSlug(title);
      expect(slug).toMatch(DB_FORMAT);
      expect(slug.length).toBeLessThanOrEqual(100);
    }
  });
});
