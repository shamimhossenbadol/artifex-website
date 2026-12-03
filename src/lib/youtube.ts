// YouTube helpers for product videos (ADR-102). Only the 11-character video ID is stored; every
// URL the site uses is built from it, so nothing an admin types ends up in an iframe or src.

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
]);

/**
 * The video ID from a YouTube link: watch?v=, youtu.be/, shorts/, embed/, live/ and v/ forms.
 * A bare 11-character ID is accepted too. Anything else (other hosts, playlists without a video,
 * malformed IDs) returns null.
 */
export function parseYoutubeId(input: string): string | null {
  const value = input.trim();
  if (ID.test(value)) return value;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let candidate: string | null | undefined;
  if (url.hostname.toLowerCase() === "youtu.be") candidate = parts[0];
  else if (parts[0] === "watch") candidate = url.searchParams.get("v");
  else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) candidate = parts[1];
  return candidate && ID.test(candidate) ? candidate : null;
}

/** The link shown back to the admin in the form. */
export function youtubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

/** Thumbnail (480×360, always present) for the click-to-play poster. */
export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/**
 * Privacy-enhanced embed, loaded only after the visitor taps play. A clean, showcase-style player
 * (ADR-107): no control bar, keyboard shortcuts, fullscreen button, annotations or captions; it
 * loops quietly and tapping the video pauses or resumes it.
 */
export function youtubeEmbedUrl(id: string, autoplay = true): string {
  const params = new URLSearchParams({
    controls: "0",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    cc_load_policy: "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
    loop: "1",
    playlist: id, // loop needs the video listed as its own playlist
  });
  if (autoplay) params.set("autoplay", "1");
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}
