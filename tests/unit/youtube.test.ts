// Product video helpers (ADR-102).
import { describe, expect, it } from "vitest";
import { videoJsonLd } from "@/lib/seo";
import { productSchema } from "@/lib/validation/product";
import { parseYoutubeId, youtubeEmbedUrl, youtubeThumbnailUrl } from "@/lib/youtube";

const ID = "dQw4w9WgXcQ";

describe("parseYoutubeId", () => {
  it("reads every common link shape", () => {
    for (const url of [
      ID,
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s&list=PL123`,
      `https://m.youtube.com/watch?v=${ID}`,
      `youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}?si=abc`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}?feature=share`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `  https://youtu.be/${ID}  `,
    ]) {
      expect(parseYoutubeId(url), url).toBe(ID);
    }
  });

  it("rejects other hosts and malformed IDs", () => {
    for (const bad of [
      "",
      "hello",
      `https://vimeo.com/${ID}`,
      `https://youtube.com.evil.com/watch?v=${ID}`,
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/playlist?list=PL123",
      `https://www.youtube.com/watch?v=${ID}"><script>`,
      "javascript:alert(1)",
    ]) {
      expect(parseYoutubeId(bad), bad).toBeNull();
    }
  });

  it("builds the poster and privacy-enhanced embed URLs", () => {
    expect(youtubeThumbnailUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
    expect(youtubeEmbedUrl(ID)).toMatch(
      new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${ID}\\?.*autoplay=1`),
    );
    expect(youtubeEmbedUrl(ID, false)).not.toContain("autoplay");
    // ADR-107: a clean player without the control bar, looping the one video.
    const url = new URL(youtubeEmbedUrl(ID));
    expect(url.searchParams.get("controls")).toBe("0");
    expect(url.searchParams.get("fs")).toBe("0");
    expect(url.searchParams.get("playlist")).toBe(ID);
  });
});

describe("product form video field", () => {
  const FORM = {
    title: "Oslo Sofa",
    slug: "",
    categoryId: "1",
    shortDescription: "A deep sofa.",
    description: "",
    priceType: "quote",
    specs: "[]",
    status: "DRAFT",
    keywords: "",
    seoTitle: "",
  };

  it("stores the ID, blank as null, and rejects other links", () => {
    const ok = productSchema.safeParse({ ...FORM, youtubeUrl: `https://youtu.be/${ID}` });
    expect(ok.success && ok.data.youtubeVideoId).toBe(ID);
    const blank = productSchema.safeParse({ ...FORM, youtubeUrl: "" });
    expect(blank.success && blank.data.youtubeVideoId).toBeNull();
    const bad = productSchema.safeParse({ ...FORM, youtubeUrl: "https://vimeo.com/1" });
    expect(bad.success).toBe(false);
  });
});

describe("videoJsonLd", () => {
  it("describes the video with absolute YouTube URLs", () => {
    const data = videoJsonLd({
      videoId: ID,
      name: "Oslo Sofa",
      description: "A deep sofa.",
      uploadDate: new Date("2026-12-03T00:00:00Z"),
    });
    expect(data["@type"]).toBe("VideoObject");
    expect(data.uploadDate).toBe("2026-12-03T00:00:00.000Z");
    expect(data.contentUrl).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});
