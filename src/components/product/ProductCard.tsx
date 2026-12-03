import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Price } from "@/components/ui/Price";
import { getPriceInfo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductCardVM } from "@/server/services/catalog.service";
import { ImagePlaceholder } from "./ImagePlaceholder";

/** Matches the grid: 2 cols mobile, 3 from md, 4 from xl (08 §3). */
export const PRODUCT_CARD_SIZES = "(min-width:1280px) 25vw, (min-width:768px) 33vw, 50vw";

type ProductCardProps = {
  product: ProductCardVM;
  /** Preload the image (first row only: the likely LCP element). */
  preload?: boolean;
  /** False on a category's own page: the name is hidden from md (phones keep it, ADR-099). */
  showCategory?: boolean;
};

/**
 * Square image, title, category and price; the whole card is one link (03 §5). From md (ADR-099)
 * the category sits above the title as a small eyebrow, a thin ink line draws under the photo on
 * hover and a "View" arrow appears beside the price. Phones are unchanged.
 */
export function ProductCard({ product, preload = false, showCategory = true }: ProductCardProps) {
  const price = getPriceInfo(product.regularPrice, product.discountPrice, product.maxPrice);

  return (
    <article className="group">
      <Link href={product.href} className="block">
        <div className="bg-sand md:after:bg-ink relative aspect-square overflow-hidden md:after:absolute md:after:inset-x-0 md:after:bottom-0 md:after:h-0.5 md:after:origin-left md:after:scale-x-0 md:after:transition-transform md:after:duration-500 md:after:ease-out md:group-hover:after:scale-x-100">
          {product.image ? (
            <Image
              src={product.image.path}
              alt={product.image.alt}
              fill
              sizes={PRODUCT_CARD_SIZES}
              preload={preload}
              className="object-cover transition-transform duration-500 ease-out motion-safe:md:group-hover:scale-[1.03]"
            />
          ) : (
            <ImagePlaceholder />
          )}
          <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
            {price.kind === "discounted" && <Badge variant="sale">-{price.percentOff}%</Badge>}
            {product.isNewArrival && <Badge variant="new">New</Badge>}
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-1 md:mt-5">
          <h3 className="text-ink line-clamp-2 text-[15px] leading-snug font-medium underline-offset-4 group-hover:underline md:text-base">
            {product.title}
          </h3>
          <p
            className={cn(
              "text-muted max-md:text-small md:text-eyebrow md:order-first md:mb-1",
              !showCategory && "md:hidden",
            )}
          >
            {product.categoryName}
          </p>
          <div className="mt-1 md:flex md:items-end md:justify-between md:gap-3">
            <Price
              regularPrice={product.regularPrice}
              discountPrice={product.discountPrice}
              maxPrice={product.maxPrice}
              from={product.hasPriceOptions}
            />
            <span
              aria-hidden
              className="text-small text-ink hidden shrink-0 items-center gap-1 pb-0.5 font-medium opacity-0 transition-opacity duration-300 group-hover:opacity-100 md:inline-flex"
            >
              View
              <ArrowRight strokeWidth={1.5} className="size-4" />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
