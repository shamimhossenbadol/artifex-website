import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/utils";
import { DEVELOPER, SITE_TAGLINE } from "@/config/site";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatHoursRange } from "@/lib/opening-hours";
import { getSiteSettings } from "@/server/services/settings.service";
import { getContactLinks } from "./contact-links";
import { FacebookIcon, InstagramIcon, YoutubeIcon } from "./SocialIcons";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { Logo } from "./Logo";

/** Desktop column label (ADR-101). */
const LABEL = "text-eyebrow text-muted mb-4";

/** Desktop contact buttons (ADR-101): one filled, one outlined; 48 px tall. */
const CTA =
  "text-small inline-flex min-h-12 items-center gap-2 rounded-full border px-5 font-medium transition-colors";

/** Desktop text links in the columns. */
const COLUMN_LINK = "text-ink-soft hover:text-ink underline-offset-4 hover:underline";

/**
 * Footer. Phones (ADR-061, ADR-064) show only logo → address → email → social icons, centred and
 * compact, then © and the credit; phone product pages hide that bar (ADR-071). From md (ADR-101):
 * an editorial band (the tagline as a large serif line with WhatsApp and Call buttons, a
 * hairline), then four columns (brand and description · showroom address and hours · contact ·
 * follow), then the © and credit bar. Phone and desktop are separate blocks so the phone footer
 * stays exactly as it was. Navigation lives in the header (no category links, ADR-035).
 */
export async function Footer() {
  const settings = await getSiteSettings();
  const { phone, telHref, whatsappHref } = getContactLinks(settings);
  const address = [settings.addressLine, settings.city].filter(Boolean).join(", ");
  const statement = settings.tagline ?? SITE_TAGLINE;
  const socials = [
    { href: settings.facebookUrl, label: "Facebook", Icon: FacebookIcon },
    { href: settings.instagramUrl, label: "Instagram", Icon: InstagramIcon },
    { href: settings.youtubeUrl, label: "YouTube", Icon: YoutubeIcon },
  ].filter((s): s is typeof s & { href: string } => Boolean(s.href));

  /** Social icons: last on phones (ADR-061); their own column from md (ADR-101). */
  const socialList = (className: string, linkClassName: string) =>
    socials.length > 0 && (
      <ul className={cn("flex items-center gap-2", className)}>
        {socials.map(({ href, label, Icon }) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "border-line text-ink-soft bg-surface inline-flex items-center justify-center rounded-full border transition-colors",
                linkClassName,
              )}
            >
              <Icon />
              <span className="sr-only">
                {settings.businessName} on {label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    );

  return (
    // Phone product pages (ADR-068): room at the bottom so the fixed price/contact bar never
    // covers the social icons or the credit line.
    <footer className="border-line bg-sand border-t max-lg:[body:has([data-product-bar])_&]:pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      {/* Phones: unchanged (ADR-061, ADR-064). */}
      <Container className="flex flex-col items-center gap-3 pt-6 pb-8 text-center md:hidden">
        <Logo variant="full" className="h-11" />
        <address className="flex flex-col items-center not-italic">
          {address && <p className="text-ink-soft text-small max-w-xs">{address}</p>}
          {settings.email && (
            <a
              href={`mailto:${settings.email}`}
              className="text-ink-soft hover:text-ink text-small inline-flex min-h-8 items-center gap-2 underline-offset-4 hover:underline"
            >
              <Mail aria-hidden strokeWidth={1.5} className="text-walnut size-4 shrink-0" />
              {settings.email}
            </a>
          )}
        </address>
        {socialList("-mt-1", "hover:text-walnut size-10")}
      </Container>

      {/* From md (ADR-101): statement band, then four columns. */}
      <Container className="hidden pt-14 pb-12 md:block lg:pt-16">
        <div className="border-line flex items-end justify-between gap-10 border-b pb-10">
          <p className="text-h2 text-ink max-w-xl text-balance">{statement}</p>
          <div className="flex shrink-0 flex-wrap justify-end gap-3">
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(CTA, "border-ink bg-ink text-bg hover:bg-ink-soft")}
              >
                <WhatsAppIcon className="size-4 shrink-0" />
                Chat on WhatsApp
              </a>
            )}
            {phone && telHref && (
              <a
                href={telHref}
                className={cn(CTA, "border-line bg-surface text-ink hover:border-ink tabular-nums")}
              >
                <Phone aria-hidden strokeWidth={1.5} className="text-walnut size-4 shrink-0" />
                {phone}
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-12 gap-y-10 pt-10 lg:grid-cols-[1.5fr_1fr_1fr_auto]">
          <div className="flex flex-col items-start gap-4">
            <Logo variant="full" className="h-12" />
            {settings.aboutShort && (
              <p className="text-ink-soft text-small line-clamp-3 max-w-xs">
                {settings.aboutShort}
              </p>
            )}
          </div>

          <address className="not-italic">
            <p className={LABEL}>Showroom</p>
            {address && (
              <p className="text-ink-soft text-small flex items-start gap-2">
                <MapPin
                  aria-hidden
                  strokeWidth={1.5}
                  className="text-walnut mt-0.5 size-4 shrink-0"
                />
                {address}
              </p>
            )}
            {settings.openingHours.length > 0 && (
              <dl className="text-small mt-4 flex flex-col gap-1.5">
                {settings.openingHours.slice(0, 3).map((entry) => (
                  <div key={entry.days} className="flex gap-3">
                    <dt className="text-ink min-w-16">{entry.days}</dt>
                    <dd className="text-ink-soft tabular-nums">{formatHoursRange(entry)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </address>

          <div>
            <p className={LABEL}>Contact</p>
            <ul className="text-small flex flex-col gap-2.5">
              {phone && telHref && (
                <li>
                  <a href={telHref} className={cn(COLUMN_LINK, "tabular-nums")}>
                    {phone}
                  </a>
                </li>
              )}
              {settings.email && (
                <li>
                  <a href={`mailto:${settings.email}`} className={COLUMN_LINK}>
                    {settings.email}
                  </a>
                </li>
              )}
              <li>
                <Link
                  href="/contact"
                  className="group text-ink inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                >
                  Find the showroom
                  <ArrowUpRight
                    aria-hidden
                    strokeWidth={1.5}
                    className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </Link>
              </li>
            </ul>
          </div>

          {socials.length > 0 && (
            <div>
              <p className={LABEL}>Follow</p>
              {socialList("", "hover:border-ink hover:bg-ink hover:text-bg size-11")}
            </div>
          )}
        </div>
      </Container>

      {/* Phone product pages (ADR-071) drop this bar: on phones it only holds the credit. */}
      <div className="border-line border-t max-md:[body:has([data-product-bar])_&]:hidden">
        {/* © on the left and the credit on the right; on phones the credit sits below. Below md
            both lines are centred on one line each, and the bottom padding (taller than the
            floating Messenger/WhatsApp stack) keeps the buttons below the text (ADR-091). */}
        <Container className="text-small text-muted flex flex-col items-center gap-0 py-2 text-center max-md:pb-[calc(7rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-between sm:gap-4 sm:py-3 sm:text-left md:py-5">
          {/* Shown on every page; the whole bar is hidden on phone product pages only (ADR-071). */}
          <p className="pt-1 sm:py-1">
            © {new Date().getFullYear()} {settings.businessName}. All rights reserved.
          </p>
          <p>
            Developed by{" "}
            <a
              href={DEVELOPER.href}
              target="_blank"
              rel="noopener noreferrer"
              data-no-track
              className="text-ink-soft hover:text-ink inline-flex min-h-8 items-center underline-offset-4 hover:underline sm:min-h-0"
            >
              {DEVELOPER.name}
            </a>
          </p>
        </Container>
      </div>
    </footer>
  );
}

/** Streaming placeholder with roughly the footer's height (phones and md+). */
export function FooterFallback() {
  return (
    <footer aria-hidden className="border-line bg-sand border-t">
      <Container className="grid gap-6 py-8 md:hidden">
        <div className="flex flex-col gap-3">
          <Skeleton className="bg-line h-11 w-32" />
          <Skeleton className="bg-line h-4 w-72" />
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="bg-line h-4 w-56" />
          <Skeleton className="bg-line h-4 w-40" />
          <Skeleton className="bg-line h-4 w-32" />
        </div>
      </Container>
      <Container className="hidden pt-14 pb-12 md:block lg:pt-16">
        <div className="border-line flex items-end justify-between gap-10 border-b pb-10">
          <Skeleton className="bg-line h-10 w-96" />
          <Skeleton className="bg-line h-12 w-72" />
        </div>
        <div className="grid grid-cols-2 gap-x-12 gap-y-10 pt-10 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="bg-line h-4 w-24" />
              <Skeleton className="bg-line h-4 w-40" />
              <Skeleton className="bg-line h-4 w-32" />
            </div>
          ))}
        </div>
      </Container>
      <div className="border-line h-12 border-t" />
    </footer>
  );
}
