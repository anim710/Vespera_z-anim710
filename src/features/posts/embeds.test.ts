import { describe, expect, it } from "vitest";
import { toEmbed } from "./embeds";
import { renderMarkdown } from "./markdown";

const YT_ID = "dQw4w9WgXcQ";
const SPOTIFY_ID = "4rOoJ6Egrf8K2IrywzwOMk";

describe("toEmbed", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${YT_ID}`],
    [`https://youtube.com/watch?v=${YT_ID}&t=42s`],
    [`https://m.youtube.com/watch?v=${YT_ID}`],
    [`https://youtu.be/${YT_ID}?si=abc`],
    [`https://www.youtube.com/shorts/${YT_ID}`],
    [`https://www.youtube.com/embed/${YT_ID}`],
  ])("turns a YouTube link into a privacy-mode player: %s", (url) => {
    expect(toEmbed(url)?.src).toBe(
      `https://www.youtube-nocookie.com/embed/${YT_ID}`,
    );
  });

  it("supports Vimeo, Spotify and SoundCloud", () => {
    expect(toEmbed("https://vimeo.com/76979871")?.src).toBe(
      "https://player.vimeo.com/video/76979871",
    );
    expect(
      toEmbed(`https://open.spotify.com/episode/${SPOTIFY_ID}?si=x`)?.src,
    ).toBe(`https://open.spotify.com/embed/episode/${SPOTIFY_ID}`);
    expect(toEmbed("https://soundcloud.com/some-artist/a-track")?.src).toBe(
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fsome-artist%2Fa-track",
    );
  });

  it.each([
    ["another site", "https://example.com/watch?v=dQw4w9WgXcQ"],
    ["look-alike host", `https://youtube.com.evil.example/watch?v=${YT_ID}`],
    ["host in the path", `https://evil.example/youtube.com/watch?v=${YT_ID}`],
    ["bad video id", "https://www.youtube.com/watch?v=short"],
    ["id with extra characters", `https://youtu.be/${YT_ID}"onload=x`],
    ["javascript url", "javascript:alert(1)"],
    ["non-numeric Vimeo id", "https://vimeo.com/channels/staff"],
    ["Spotify user page", "https://open.spotify.com/user/someone"],
    ["SoundCloud with dots", "https://soundcloud.com/../../evil"],
    ["not a url", "hello"],
  ])("refuses %s", (_, url) => {
    expect(toEmbed(url)).toBeNull();
  });
});

describe("renderMarkdown embeds", () => {
  it("turns a supported link on its own line into a sandboxed player", async () => {
    const { html } = await renderMarkdown(
      `Watch this:\n\nhttps://youtu.be/${YT_ID}\n\nThanks!`,
    );
    expect(html).toContain(
      `<iframe src="https://www.youtube-nocookie.com/embed/${YT_ID}"`,
    );
    expect(html).toContain('sandbox="');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("<p>Thanks!</p>");
  });

  it("keeps a supported link inside a sentence as a normal link", async () => {
    const { html } = await renderMarkdown(
      `See https://youtu.be/${YT_ID} for more.`,
    );
    expect(html).not.toContain("<iframe");
    expect(html).toContain(`href="https://youtu.be/${YT_ID}"`);
  });

  it("keeps links to other sites as links, and still strips raw iframes", async () => {
    const { html } = await renderMarkdown(
      'https://example.com/video\n\n<iframe src="https://www.youtube-nocookie.com/embed/x"></iframe>',
    );
    expect(html).not.toContain("<iframe");
    expect(html).toContain('href="https://example.com/video"');
  });
});
