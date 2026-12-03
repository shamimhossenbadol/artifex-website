"use client";
// Price options on the product page (ADR-103): chips to choose a set (e.g. 3+2+1), the chosen
// option's price, then the WhatsApp/Messenger buttons, whose message names the option and price.
// Native radios styled as chips: keyboard and screen readers work as for any radio group.
import { useState, type ReactNode } from "react";
import { Price } from "@/components/ui/Price";
import { getPriceInfo, priceText } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProductInquiry, type ProductInquiryProps } from "./ProductInquiry";

export type PriceOptionVM = {
  id: number;
  label: string;
  price: number;
  discountPrice: number | null;
};

export function OptionPricing({
  options,
  legend,
  inquiry,
  children,
}: {
  options: PriceOptionVM[];
  /** "Choose a set" for sofas, "Choose an option" otherwise. */
  legend: string;
  inquiry: Omit<ProductInquiryProps, "priceLabel" | "quote">;
  /** Shown between the price and the buttons (e.g. the Made to order note). */
  children?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState(options[0]?.id);
  const selected = options.find((o) => o.id === selectedId) ?? options[0];
  if (!selected) return null;
  const info = getPriceInfo(selected.price, selected.discountPrice);

  return (
    <>
      <fieldset className="mt-5">
        <legend className="text-small text-muted mb-2.5">{legend}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const checked = o.id === selected.id;
            const onSale = o.discountPrice !== null && o.discountPrice < o.price;
            return (
              <label
                key={o.id}
                className={cn(
                  "relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-medium tabular-nums transition-colors",
                  "has-[:focus-visible]:outline-walnut has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                  checked
                    ? "border-ink bg-ink text-bg"
                    : "border-line bg-surface text-ink hover:border-ink",
                )}
              >
                <input
                  type="radio"
                  name="price-option"
                  value={o.id}
                  checked={checked}
                  onChange={() => setSelectedId(o.id)}
                  className="sr-only"
                />
                {o.label}
                {onSale && (
                  <span
                    aria-label="on sale"
                    className={cn("size-1.5 rounded-full", checked ? "bg-bg" : "bg-sale")}
                  />
                )}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div aria-live="polite">
        <Price
          regularPrice={selected.price}
          discountPrice={selected.discountPrice}
          showBadge
          className="mt-4"
        />
      </div>
      {children}
      <ProductInquiry
        {...inquiry}
        productTitle={`${inquiry.productTitle} (${selected.label})`}
        priceLabel={priceText(info) ?? ""}
      />
    </>
  );
}
