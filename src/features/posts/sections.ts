// Kept free of server imports: the editor (a client component) uses it too.

/** Stored in posts.section; each value is also the page URL: /s/<section>. */
export const POST_SECTIONS = [
  "article",
  "podcast",
  "tech-talk",
  "current-affairs",
  "daily-news",
  "video",
] as const;

export type PostSection = (typeof POST_SECTIONS)[number];

export const SECTION_INFO: Record<
  PostSection,
  { label: string; title: string; blurb: string }
> = {
  article: {
    label: "Article",
    title: "Articles",
    blurb: "Writing on anything, from tutorials to essays.",
  },
  podcast: {
    label: "Podcast",
    title: "Podcasts",
    blurb: "Episodes with show notes. Paste a Spotify or SoundCloud link.",
  },
  "tech-talk": {
    label: "Tech Talk",
    title: "Tech Talks",
    blurb: "Talks, demos and conference sessions.",
  },
  "current-affairs": {
    label: "Current Affairs",
    title: "Current Affairs",
    blurb: "Analysis and opinion on what's happening now.",
  },
  "daily-news": {
    label: "Daily News",
    title: "Daily News",
    blurb: "News written by members, plus the latest headlines.",
  },
  video: {
    label: "Video",
    title: "Videos",
    blurb: "Videos with notes. Paste a YouTube or Vimeo link.",
  },
};

export function isPostSection(value: string): value is PostSection {
  return (POST_SECTIONS as readonly string[]).includes(value);
}
