import { ExternalLink, ImageOff, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { PostRowActions } from "@/components/admin/blog/PostRowActions";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Pagination } from "@/components/ui/Pagination";
import { formatPostDate } from "@/lib/blog";
import { adminPostQuerySchema } from "@/lib/validation/blog";
import { requireAdmin } from "@/server/services/auth.service";
import { listAdminPosts } from "@/server/services/blog-admin.service";

export const metadata: Metadata = { title: "Journal" };

const listHref = (page: number) => (page > 1 ? `/admin/blog?page=${page}` : "/admin/blog");

const ICON_LINK =
  "text-ink-soft hover:text-ink hover:bg-sand inline-flex size-11 items-center justify-center rounded-md transition-colors duration-200";

/** Journal (07 §3.4): newest first, 20 per page. No search or filters: there are only a few
 * posts (ADR-093). */
export default async function BlogAdminPage({ searchParams }: PageProps<"/admin/blog">) {
  await requireAdmin();
  const query = adminPostQuerySchema.parse(await searchParams);
  const list = await listAdminPosts({ q: undefined, page: query.page });

  return (
    <>
      <AdminPageHeader
        title="Journal"
        action={
          <ButtonLink href="/admin/blog/new">
            <Plus aria-hidden strokeWidth={1.5} className="size-4" />
            Write post
          </ButtonLink>
        }
      />

      <AdminPanel className="sm:p-3">
        {list.items.length === 0 ? (
          <p className="text-muted p-3">No posts yet. Write your first one.</p>
        ) : (
          <ul className="admin-stagger divide-line flex flex-col divide-y">
            {list.items.map((post) => {
              const live = post.status === "PUBLISHED";
              return (
                <li
                  key={post.id}
                  className="hover:bg-bg flex flex-col gap-3 rounded-lg p-3 transition-colors duration-200 md:flex-row md:items-center md:gap-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="bg-sand ring-line relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md ring-1">
                      {post.coverImagePath ? (
                        <Image
                          src={post.coverImagePath}
                          alt=""
                          fill
                          sizes="5rem"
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
                        href={`/admin/blog/${post.id}`}
                        className="text-ink block truncate font-semibold tracking-tight hover:underline"
                      >
                        {post.title}
                      </Link>
                      <p className="text-small text-muted truncate">
                        {post.publishedAt ? `Published ${formatPostDate(post.publishedAt)} · ` : ""}
                        Updated {formatPostDate(post.updatedAt)}
                      </p>
                      <div className="mt-1">
                        <Badge variant={live ? "new" : "neutral"}>
                          {live ? "Published" : "Draft"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Link href={`/admin/blog/${post.id}`} className={ICON_LINK}>
                      <Pencil aria-hidden strokeWidth={1.5} className="size-5" />
                      <span className="sr-only">Edit “{post.title}”</span>
                    </Link>
                    {live && (
                      <Link href={`/blog/${post.slug}`} target="_blank" className={ICON_LINK}>
                        <ExternalLink aria-hidden strokeWidth={1.5} className="size-5" />
                        <span className="sr-only">View “{post.title}” on the site</span>
                      </Link>
                    )}
                    <PostRowActions id={post.id} title={post.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={list.page} pageCount={list.pageCount} hrefFor={listHref} />
      </AdminPanel>
    </>
  );
}
