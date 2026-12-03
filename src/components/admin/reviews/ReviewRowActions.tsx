"use client";
// Approve / reject / feature / delete one review from the list (ADR-104).
import { Check, Star, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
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
      try {
        const result = await fn();
        if (!result.ok) toast.error(result.error);
        else toast.success(result.message ?? "Saved.");
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-1">
      {status !== "APPROVED" && (
        <Button disabled={pending} onClick={() => run(() => setReviewStatusAction(id, "APPROVED"))}>
          <Check aria-hidden strokeWidth={1.5} className="size-4" />
          Approve<span className="sr-only"> review by {name}</span>
        </Button>
      )}
      {status !== "REJECTED" && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => run(() => setReviewStatusAction(id, "REJECTED"))}
        >
          <X aria-hidden strokeWidth={1.5} className="size-4" />
          Reject<span className="sr-only"> review by {name}</span>
        </Button>
      )}
      {status === "APPROVED" && (
        <button
          type="button"
          disabled={pending}
          aria-pressed={isFeatured}
          onClick={() => run(() => setReviewFeaturedAction(id, !isFeatured))}
          className="text-ink-soft hover:text-ink hover:bg-sand inline-flex size-11 items-center justify-center rounded-md transition-colors duration-200 disabled:opacity-50"
        >
          <Star
            aria-hidden
            strokeWidth={1.5}
            className={cn("size-5", isFeatured && "fill-walnut text-walnut")}
          />
          <span className="sr-only">Feature review by {name} on the homepage</span>
        </button>
      )}
      <ConfirmButton
        variant="ghost"
        disabled={pending}
        title={`Delete the review by ${name}?`}
        description="It's removed from the website and from this list. This can't be undone."
        onConfirm={() => run(() => deleteReviewAction(id))}
      >
        Delete
      </ConfirmButton>
    </div>
  );
}
