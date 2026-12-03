"use client";
// Homepage reviews carousel (ADR-104): a manual scroll-snap row, never autoplay (AGENTS.md §5).
// Phones swipe with the next card peeking; from md, ‹ › buttons scroll one card at a time.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const BUTTON =
  "border-line bg-surface text-ink hover:border-ink inline-flex size-11 items-center justify-center rounded-full border transition-colors disabled:pointer-events-none disabled:opacity-30";

export function ReviewsCarousel({ label, children }: { label: string; children: ReactNode[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setEdges({
          start: el.scrollLeft <= 4,
          end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
        }),
      );
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const scrollBy = (dir: -1 | 1) => {
    const el = track.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: dir * (card.getBoundingClientRect().width + 24),
      behavior: reduce ? "auto" : "smooth",
    });
  };

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <ul
        ref={track}
        tabIndex={0}
        className="flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-4 overflow-x-auto px-4 pb-2 outline-none sm:scroll-px-6 sm:px-6 md:scroll-px-0 md:gap-6 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {children.map((child, i) => (
          <li
            key={i}
            className="w-[85%] shrink-0 snap-start sm:w-[60%] md:w-[calc((100%-3rem)/3)]"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${children.length}`}
          >
            {child}
          </li>
        ))}
      </ul>
      {children.length > 3 && (
        <div className="mt-8 hidden justify-end gap-2 md:flex">
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            disabled={edges.start}
            className={cn(BUTTON)}
          >
            <ChevronLeft aria-hidden strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Previous reviews</span>
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            disabled={edges.end}
            className={cn(BUTTON)}
          >
            <ChevronRight aria-hidden strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Next reviews</span>
          </button>
        </div>
      )}
    </div>
  );
}
