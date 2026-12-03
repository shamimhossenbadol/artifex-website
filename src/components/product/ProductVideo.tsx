"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { youtubeEmbedUrl, youtubeThumbnailUrl } from "@/lib/youtube";

/**
 * Click-to-play YouTube video (ADR-102): a poster button until the visitor taps, then the
 * youtube-nocookie player. Nothing from YouTube except the poster image loads before that. The
 * player is clean and minimal (no control bar; tap to pause), ADR-107.
 */
export function ProductVideo({ videoId, title }: { videoId: string; title: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="bg-ink relative aspect-video w-full overflow-hidden">
      {playing ? (
        <iframe
          src={youtubeEmbedUrl(videoId)}
          title={`Video: ${title}`}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group absolute inset-0 flex size-full items-center justify-center"
        >
          {/* A plain img: the poster comes from YouTube, not our media domain (CSP allows it). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={youtubeThumbnailUrl(videoId)}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full scale-[1.02] object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
          <span
            aria-hidden
            className="bg-bg/85 text-ink ring-bg/40 relative inline-flex size-16 items-center justify-center rounded-full ring-8 backdrop-blur-sm transition-transform duration-300 group-hover:scale-105 md:size-20 md:ring-[12px]"
          >
            <Play strokeWidth={1.5} className="ml-1 size-6 fill-current md:size-7" />
          </span>
          <span className="sr-only">Play video: {title}</span>
        </button>
      )}
    </div>
  );
}
