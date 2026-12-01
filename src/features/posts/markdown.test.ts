import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("renders headings, GFM tables and fenced code with a language class", async () => {
    const { html } = await renderMarkdown(
      "# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```ts\nconst x = 1;\n```",
    );
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<table>");
    expect(html).toContain('<code class="language-ts">');
  });

  it.each([
    ["raw script tag", "<script>alert(1)</script>"],
    ["event handler", '<img src="x" onerror="alert(1)">'],
    ["javascript: link", "[click](javascript:alert(1))"],
    ["iframe", '<iframe src="https://evil.example"></iframe>'],
    ["style injection", '<p style="position:fixed">x</p>'],
  ])("strips XSS vector: %s", async (_, input) => {
    const { html } = await renderMarkdown(input);
    expect(html).not.toMatch(/<script|onerror|javascript:|<iframe|style=/i);
  });

  it("marks links as user-generated so spam links pass no SEO value", async () => {
    const { html } = await renderMarkdown("[site](https://example.com)");
    expect(html).toContain(
      '<a href="https://example.com" rel="nofollow ugc noopener">site</a>',
    );
  });

  it("keeps only images hosted on our own Cloudinary, lazily loaded", async () => {
    const ours =
      "https://res.cloudinary.com/demo/image/upload/c_limit,w_1600/x/y";
    const { html } = await renderMarkdown(
      `![ours](${ours}) ![pixel](https://tracker.example/p.gif) ![other](https://res.cloudinary.com/evil/image/upload/z)`,
      { imageUrlPrefix: "https://res.cloudinary.com/demo/image/upload/" },
    );
    expect(html).toContain(`<img src="${ours}" alt="ours" loading="lazy">`);
    expect(html).not.toContain("tracker.example");
    expect(html).not.toContain("/evil/");
  });

  it.each([
    [
      "dot segments",
      "https://res.cloudinary.com/demo/image/upload/../../evil/image/upload/x",
    ],
    [
      "encoded dots",
      "https://res.cloudinary.com/demo/image/upload/%2e%2e/%2e%2e/evil/x",
    ],
    [
      "backslashes",
      "https://res.cloudinary.com/demo/image/upload/..\..\evil/x",
    ],
    [
      "credentials",
      "https://res.cloudinary.com/demo/image/upload/@evil.example/x",
    ],
  ])("drops images that only look like ours: %s", async (_, src) => {
    const { html } = await renderMarkdown(`![x](<${src}>)`, {
      imageUrlPrefix: "https://res.cloudinary.com/demo/image/upload/",
    });
    expect(html).not.toContain("<img");
  });

  it("drops every image when uploads aren't configured", async () => {
    const { html } = await renderMarkdown("![a](https://example.com/a.png)");
    expect(html).not.toContain("<img");
  });

  it("builds a plain-text excerpt without Markdown syntax", async () => {
    const { excerpt } = await renderMarkdown(
      "# Hello **world**\n\nSome `code` and a [link](https://x.y).",
    );
    expect(excerpt).toBe("Hello world Some code and a link.");
  });

  it("keeps raw HTML and code blocks out of the excerpt and separates list items", async () => {
    const { excerpt } = await renderMarkdown(
      'Intro.\n\n- Better Auth\n- Drizzle\n\n```ts\nconst x = 1;\n```\n\n<img src=x onerror="alert(1)">\n\nDone.',
    );
    expect(excerpt).toBe("Intro. Better Auth Drizzle Done.");
  });

  it("caps the excerpt at 200 characters on a word boundary", async () => {
    const { excerpt } = await renderMarkdown("word ".repeat(100));
    expect(excerpt.length).toBeLessThanOrEqual(201);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt).not.toMatch(/wor…$/);
  });

  it("estimates reading time at ~200 words per minute, minimum 1 for any text", async () => {
    expect((await renderMarkdown("")).readingMinutes).toBe(0);
    expect((await renderMarkdown("one")).readingMinutes).toBe(1);
    expect((await renderMarkdown("w ".repeat(450))).readingMinutes).toBe(3);
  });
});
