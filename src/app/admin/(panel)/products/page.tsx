import { ExternalLink, ImageOff, Pencil, Plus, Search, X } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { AutoSubmitForm } from "@/components/admin/AutoSubmitForm";
import { ProductStatusToggle } from "@/components/admin/products/ProductStatusToggle";
import { ProductRowActions } from "@/components/admin/products/ProductRowActions";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Price } from "@/components/ui/Price";
import { Select } from "@/components/ui/Select";
import { formatPostDate } from "@/lib/blog";
import { adminProductQuerySchema, type AdminProductQuery } from "@/lib/validation/product";
import { requireAdmin } from "@/server/services/auth.service";
import { getCategoryOptions, listAdminProducts } from "@/server/services/product-admin.service";

export const metadata: Metadata = { title: "Products" };

function listHref(query: AdminProductQuery, page: number): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.status) params.set("status", query.status);
  if (query.flag) params.set("flag", query.flag);
  if (query.sort) params.set("sort", query.sort);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/admin/products?${qs}` : "/admin/products";
}

const ICON_LINK =
  "text-ink-soft hover:text-ink hover:bg-sand inline-flex size-11 items-center justify-center rounded-md transition-colors duration-200";
/** Toolbar dropdowns size to their text so the whole toolbar fits one line (ADR-093). */
const FILTER = "w-auto";

/** Products (07 §3.2): search, filters, sort, 20 per page. */
export default async function ProductsAdminPage({ searchParams }: PageProps<"/admin/products">) {
  await requireAdmin();
  const query = adminProductQuerySchema.parse(await searchParams);
  const [list, categories] = await Promise.all([listAdminProducts(query), getCategoryOptions()]);
  const filtered = Boolean(query.q || query.category || query.status || query.flag);

  return (
    <>
      <AdminPageHeader
        title="Products"
        action={
          <ButtonLink href="/admin/products/new">
            <Plus aria-hidden strokeWidth={1.5} className="size-4" />
            Add product
          </ButtonLink>
        }
      />

      {/* One compact toolbar (ADR-093): a GET form, so the URL can be bookmarked; dropdowns apply
          straight away and the search applies on Enter. */}
      <AutoSubmitForm
        action="/admin/products"
        role="search"
        aria-label="Filter products"
        className="mb-4 flex flex-wrap items-center gap-2"
      >
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Search by title</span>
          <Search
            aria-hidden
            strokeWidth={1.5}
            className="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            name="q"
            type="search"
            defaultValue={query.q ?? ""}
            placeholder="Search products"
            maxLength={60}
            className="pl-9"
          />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <Select name="category" defaultValue={query.category ?? ""} className={FILTER}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="sr-only">Status</span>
          <Select name="status" defaultValue={query.status ?? ""} className={FILTER}>
            <option value="">Any status</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
          </Select>
        </label>
        <label>
          <span className="sr-only">Show only</span>
          <Select name="flag" defaultValue={query.flag ?? ""} className={FILTER}>
            <option value="">All products</option>
            <option value="popular">Popular</option>
            <option value="new">New arrivals</option>
            <option value="sale">On sale</option>
            <option value="no-images">Without photos</option>
          </Select>
        </label>
        <label>
          <span className="sr-only">Sort</span>
          <Select name="sort" defaultValue={query.sort ?? "updated"} className={FILTER}>
            <option value="updated">Recently updated</option>
            <option value="title">Title A–Z</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </Select>
        </label>
        {/* Enter in the search box submits through this; dropdowns submit themselves. */}
        <button type="submit" className="sr-only">
          Apply filters
        </button>
        {filtered && (
          <Link
            href="/admin/products"
            className="text-small text-ink-soft hover:text-ink inline-flex min-h-11 items-center gap-1 px-2"
          >
            <X aria-hidden strokeWidth={1.5} className="size-4" />
            Clear
          </Link>
        )}
      </AutoSubmitForm>

      <AdminPanel className="sm:p-3">
        {list.items.length === 0 ? (
          <p className="text-muted p-3">
            {filtered ? "No products match these filters." : "No products yet. Add your first one."}
          </p>
        ) : (
          <ul className="admin-stagger divide-line flex flex-col divide-y">
            {list.items.map((p) => {
              const live = p.status === "PUBLISHED" && p.category.isActive;
              return (
                <li
                  key={p.id}
                  className="hover:bg-bg flex flex-col gap-3 rounded-lg p-3 transition-colors duration-200 md:flex-row md:items-center md:gap-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="bg-sand ring-line relative size-16 shrink-0 overflow-hidden rounded-md ring-1">
                      {p.imagePath ? (
                        <Image
                          src={p.imagePath}
                          alt=""
                          fill
                          sizes="4rem"
                          className="object-cover"
                        />
                      ) : (
                        <ImageOff
                          aria-hidden
                          strokeWidth={1.5}
                          className="text-muted absolute inset-0 m-auto size-5"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="text-ink block truncate font-semibold tracking-tight hover:underline"
                      >
                        {p.title}
                      </Link>
                      <p className="text-small text-muted mt-0.5 truncate">
                        {p.category.name} · Updated {formatPostDate(p.updatedAt)}
                        {p.imageCount === 0 && " · No photos"}
                        {p.status === "PUBLISHED" &&
                          !p.category.isActive &&
                          " · Hidden: its category is hidden"}
                      </p>
                      {(p.isPopular || p.isNewArrival) && (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {p.isPopular && <Badge>Popular</Badge>}
                          {p.isNewArrival && <Badge>New</Badge>}
                        </div>
                      )}
                    </div>
                  </div>
                  <Price
                    regularPrice={p.regularPrice}
                    discountPrice={p.discountPrice}
                    maxPrice={p.maxPrice}
                    from={p.hasPriceOptions}
                    className="text-small font-medium md:w-44 md:justify-end md:text-right"
                  />
                  <ProductStatusToggle id={p.id} title={p.title} status={p.status} />
                  <div className="flex items-center gap-1">
                    <Link href={`/admin/products/${p.id}`} className={ICON_LINK}>
                      <Pencil aria-hidden strokeWidth={1.5} className="size-5" />
                      <span className="sr-only">Edit “{p.title}”</span>
                    </Link>
                    {live && (
                      <Link href={`/products/${p.slug}`} target="_blank" className={ICON_LINK}>
                        <ExternalLink aria-hidden strokeWidth={1.5} className="size-5" />
                        <span className="sr-only">View “{p.title}” on the site</span>
                      </Link>
                    )}
                    <ProductRowActions id={p.id} title={p.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination
          page={list.page}
          pageCount={list.pageCount}
          hrefFor={(page) => listHref(query, page)}
        />
      </AdminPanel>
    </>
  );
}
