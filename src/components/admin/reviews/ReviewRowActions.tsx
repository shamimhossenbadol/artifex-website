"use client";
// Approve / reject / feature / edit / delete one review from the list (ADR-104, ADR-109): round
// pill buttons. Approve is the one filled button; Reject and Delete turn red only on hover.
import { Check, Pencil, Star, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";
import type { ReviewStatus } from "@/lib/reviews";
import { cn } from "@/lib/utils";
import {
  deleteReviewAction,
  setReviewFeaturedAction,
  setReviewStatusAction,
} from "@/server/actions/review.actions";
import { ConfirmButton } from "../ConfirmButton";
import { useToast } from "../Toaster";

const PILL =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-200 focus-visible:focus-ring active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50";
const OUTLINE = "border-line bg-surface text-ink-soft border";
const ROUND = "size-10 px-0";

export function ReviewRowActions({
  id,
  name,
  status,
  isFeatured,
}: {
  id: number;
  name: string;
  status: ReviewStatus;
  isFeatured: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionResult>) =>
    startTransition(async () => {
      let ok = false;
      try {
        const result = await fn();
        ok = result.ok;
        if (!result.ok) toast.error(result.error);
        else toast.success(result.message ?? "Saved.");
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
      // A successful action re-renders this page in its own response (ADR-109).
      if (!ok) router.refresh();
    });

  return (
    <div className="flex w-full flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      {status !== "APPROVED" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setReviewStatusAction(id, "APPROVED"))}
          className={cn(PILL, "bg-success shadow-card text-white hover:brightness-110")}
        >
          <Check aria-hidden strokeWidth={2} className="size-4" />
          Approve<span className="sr-only"> review by {name}</span>
        </button>
      )}
      {status !== "REJECTED" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setReviewStatusAction(id, "REJECTED"))}
          className={cn(
            PILL,
            OUTLINE,
            "hover:border-danger/40 hover:bg-danger/5 hover:text-danger",
          )}
        >
          <X aria-hidden strokeWidth={1.75} className="size-4" />
          Reject<span className="sr-only"> review by {name}</span>
        </button>
      )}
      {status === "APPROVED" && (
        <button
          type="button"
          disabled={pending}
          aria-pressed={isFeatured}
          onClick={() => run(() => setReviewFeaturedAction(id, !isFeatured))}
          className={cn(
            PILL,
            "border",
            isFeatured
              ? "border-gold bg-gold/15 text-gold-dark hover:bg-gold/25"
              : cn(OUTLINE, "hover:border-gold hover:text-gold-dark"),
          )}
        >
          <Star
            aria-hidden
            strokeWidth={1.5}
            className={cn("size-4", isFeatured && "fill-gold text-gold")}
          />
          {isFeatured ? "Featured" : "Feature"}
          <span className="sr-only"> review by {name} on the homepage</span>
        </button>
      )}

      <span className="flex-1" />

      <Link
        href={`/admin/reviews/${id}`}
        className={cn(PILL, OUTLINE, ROUND, "hover:border-ink hover:text-ink")}
      >
        <Pencil aria-hidden strokeWidth={1.5} className="size-4" />
        <span className="sr-only">Edit review by {name}</span>
      </Link>
      <ConfirmButton
        variant="secondary"
        disabled={pending}
        className={cn(
          PILL,
          OUTLINE,
          ROUND,
          "hover:border-danger/40 hover:bg-danger/5 hover:text-danger",
        )}
        title={`Delete the review by ${name}?`}
        description="It's removed from the website and from this list. This can't be undone."
        onConfirm={() => run(() => deleteReviewAction(id))}
      >
        <Trash2 aria-hidden strokeWidth={1.5} className="size-4" />
        <span className="sr-only">Delete review by {name}</span>
      </ConfirmButton>
    </div>
  );
}
