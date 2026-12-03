/**
 * Video and podcast players for links pasted on their own line in a post.
 * The player URL is rebuilt from a strictly matched id, never copied from the
 * pasted link, so only these four players can ever be framed.
 */
export type Embed = { src: string; title: string; kind: "video" | "audio" };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const SPOTIFY_TYPES = new Set([
  "episode",
  "show",
  "track",
  "album",
  "playlist",
]);
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SOUNDCLOUD_PATH = /^\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)?$/;

function youtubeId(url: URL): string | undefined {
  if (url.hostname === "youtu.be") return url.pathname.slice(1);
  if (
    !["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)
  ) {
    return undefined;
  }
  if (url.pathname === "/watch") return url.searchParams.get("v") ?? undefined;
  const [, kind, id] = url.pathname.split("/");
  return kind === "shorts" || kind === "embed" ? id : undefined;
}

export function toEmbed(link: string): Embed | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const yt = youtubeId(url);
  if (yt !== undefined) {
    return YOUTUBE_ID.test(yt)
      ? {
          // The no-cookie domain sets no tracking cookies until playback.
          src: `https://www.youtube-nocookie.com/embed/${yt}`,
          title: "YouTube video",
          kind: "video",
        }
      : null;
  }

  if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
    const id = url.pathname.slice(1);
    return /^\d{1,12}$/.test(id)
      ? {
          src: `https://player.vimeo.com/video/${id}`,
          title: "Vimeo video",
          kind: "video",
        }
      : null;
  }

  if (url.hostname === "open.spotify.com") {
    const [, type, id] = url.pathname.split("/");
    return SPOTIFY_TYPES.has(type) && SPOTIFY_ID.test(id ?? "")
      ? {
          src: `https://open.spotify.com/embed/${type}/${id}`,
          title: "Spotify player",
          kind: "audio",
        }
      : null;
  }

  if (
    url.hostname === "soundcloud.com" ||
    url.hostname === "www.soundcloud.com"
  ) {
    return SOUNDCLOUD_PATH.test(url.pathname)
      ? {
          src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${url.pathname}`)}`,
          title: "SoundCloud player",
          kind: "audio",
        }
      : null;
  }

  return null;
}
