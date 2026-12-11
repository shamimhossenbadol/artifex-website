import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import type { HomeHeroVM } from "@/server/services/home.service";
import { HeroSlider } from "./HeroSlider";

/**
 * Homepage hero (05 §3). With photos (ADR-130, superseding the on-photo text of ADR-089): an
 * image-only slider on every screen, with no text, buttons or scrim over the photos; the heading
 * stays as a screen-reader-only <h1> for accessibility and search. With no photos, an editorial,
 * typographic hero on ivory. The heading uses a transform-only entrance so LCP isn't delayed
 * (ADR-021).
 */
export function Hero({ hero }: { hero: HomeHeroVM }) {
  if (hero.slides.length > 0) {
    return (
      <HeroSlider slides={hero.slides} labelledBy="hero-heading">
        <h1 id="hero-heading" className="sr-only">
          {hero.heading}
        </h1>
      </HeroSlider>
    );
  }
  const frame = "relative isolate flex items-center overflow-hidden bg-bg md:min-h-[68vh]";
  const content = (
    <Container className="py-12 md:py-24">
      <div className="bg-bg max-w-3xl md:mx-auto md:px-10 md:py-8 md:text-center">
        {hero.eyebrow && <p className="animate-rise text-eyebrow text-walnut">{hero.eyebrow}</p>}
        <h1 id="hero-heading" className="animate-settle text-display text-ink mt-4">
          {hero.heading}
        </h1>
        {hero.subheading && (
          <p className="animate-rise stagger-1 text-body-lg mt-5 max-w-xl md:mx-auto">
            {hero.subheading}
          </p>
        )}
        <div className="animate-rise stagger-2 mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap md:justify-center">
          <ButtonLink href={hero.cta.href} size="lg" className="w-full sm:w-auto">
            {hero.cta.label}
          </ButtonLink>
          {hero.secondary && (
            <ButtonLink
              href={hero.secondary.href}
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto"
            >
              {hero.secondary.label}
            </ButtonLink>
          )}
        </div>
      </div>
    </Container>
  );

  return (
    <section aria-labelledby="hero-heading" className={frame}>
      {/* Decorative fine lines that echo the logo's underline: CSS only, no image weight. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden md:block">
        <div className="border-line absolute inset-x-0 top-1/2 border-t" />
        <div className="border-line absolute inset-y-0 left-1/2 hidden border-l md:block" />
      </div>
      {content}
    </section>
  );
}
