"use client";
// The public /review form (ADR-104): a big star picker with warm labels, name, an optional
// product, and the message with tap-to-add starters. A honeypot and the time on the form keep
// bots out without a CAPTCHA. Submits to submitReviewAction; the review waits for the admin.
// With `invite` (ADR-125, the one-time link from a salesman) it submits to
// submitInvitedReviewAction instead and ends on the coupon the review earned, if any.
import { CheckCircle2, Gift, Star } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import type { ActionResult } from "@/lib/action-result";
import {
  RATING_LABELS,
  REVIEW_MESSAGE_MAX,
  REVIEW_MESSAGE_MIN,
  REVIEW_NAME_MAX,
  REVIEW_PROMPTS,
} from "@/lib/reviews";
import { cn } from "@/lib/utils";
import { submitInvitedReviewAction, submitReviewAction } from "@/server/actions/review.actions";
import { CouponDialog } from "./CouponCard";

type Result = ActionResult<{ code: string | null }>;

async function submitGeneric(_prev: Result | null, formData: FormData): Promise<Result> {
  const result = await submitReviewAction(null, formData);
  return result.ok ? { ok: true } : result;
}

type ProductGroup = { category: string; products: { id: number; title: string }[] };

export function ReviewForm({
  products,
  defaultProductId,
  invite,
}: {
  products: ProductGroup[];
  defaultProductId: number | null;
  /** The one-time link token (ADR-125). */
  invite?: string;
}) {
  const [state, action, pending] = useActionState<Result | null, FormData>(
    invite ? submitInvitedReviewAction : submitGeneric,
    null,
  );
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  // Bumped on every tap so the pop/burst animation replays (ADR-107).
  const [tap, setTap] = useState(0);
  // Controlled, so a failed submit (React resets uncontrolled fields after an action) keeps them.
  const [name, setName] = useState("");
  const [productId, setProductId] = useState(
    defaultProductId === null ? "" : String(defaultProductId),
  );
  const [message, setMessage] = useState("");
  const shownAt = useRef(0);
  const elapsed = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLDivElement>(null);
  // The coupon dialog opens with the thank-you; closing it leaves a button to reopen it.
  const [couponOpen, setCouponOpen] = useState(true);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (state?.ok) done.current?.focus();
  }, [state]);

  if (state?.ok) {
    const code = state.data?.code ?? null;
    return (
      <div
        ref={done}
        tabIndex={-1}
        role="status"
        className="border-line bg-surface flex flex-col items-center rounded-xl border px-5 py-12 text-center outline-none md:px-12 md:py-20"
      >
        <CheckCircle2 aria-hidden strokeWidth={1.25} className="text-success size-12" />
        <h2 className="text-h2 mt-6">Thank you!</h2>
        <p className="text-body-lg text-ink-soft mt-3 max-w-md">
          Thank you for sharing your experience with Artifex. It means a lot to a small workshop
          like ours.
        </p>
        {code && couponOpen && <CouponDialog code={code} onClose={() => setCouponOpen(false)} />}
        {code && (
          <button
            type="button"
            onClick={() => setCouponOpen(true)}
            className="bg-espresso text-gold focus-visible:focus-ring mt-8 inline-flex h-12 w-full max-w-xs items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-transform active:scale-[0.98]"
          >
            <Gift aria-hidden strokeWidth={1.75} className="size-4" />
            Show my coupon
          </button>
        )}
        <div
          className={cn(
            "flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row",
            code ? "mt-3" : "mt-8",
          )}
        >
          <Link
            href="/products"
            className="bg-ink text-bg hover:bg-ink-soft tracking-button focus-visible:focus-ring inline-flex h-11 items-center justify-center rounded-md px-6 text-sm font-medium transition-colors"
          >
            Browse furniture
          </Link>
          <Link
            href="/reviews"
            className="border-ink text-ink hover:bg-ink hover:text-bg tracking-button focus-visible:focus-ring inline-flex h-11 items-center justify-center rounded-md border px-6 text-sm font-medium transition-colors"
          >
            Read reviews
          </Link>
        </div>
      </div>
    );
  }

  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const shown = hover || rating;
  // Until the visitor touches the stars, a slow 1 → 5 wave invites a full rating.
  const idle = rating === 0 && hover === 0;
  const choose = (value: number) => {
    setRating(value);
    setHover(0); // show the chosen stars (and their pop) even while the pointer is still on one
    setTap((t) => t + 1);
  };

  const addPrompt = (text: string) =>
    setMessage((m) =>
      m.includes(text.trim())
        ? m
        : (m + (m && !m.endsWith(" ") ? " " : "") + text).slice(0, REVIEW_MESSAGE_MAX),
    );

  return (
    <form
      action={action}
      onSubmit={() => {
        if (elapsed.current) elapsed.current.value = String(Date.now() - shownAt.current);
      }}
      className="border-line bg-surface flex flex-col gap-7 overflow-hidden rounded-xl border pb-6 md:gap-8 md:pb-10"
      noValidate
    >
      <fieldset className="bg-sand border-line border-b px-3 pt-6 pb-5 text-center md:px-8 md:pt-9 md:pb-7">
        <legend className="sr-only">How was your experience?</legend>
        <p aria-hidden className="text-h3">
          How was your experience?
        </p>
        <div
          className="mt-4 flex items-center justify-center gap-1 min-[360px]:gap-1.5 md:gap-2"
          onMouseLeave={() => setHover(0)}
        >
          {RATING_LABELS.map((label, i) => {
            const value = i + 1;
            return (
              <label
                key={value}
                className="group has-[:focus-visible]:outline-walnut relative cursor-pointer rounded-sm p-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
                onMouseEnter={() => setHover(value)}
              >
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => choose(value)}
                  onClick={() => {
                    if (rating === value) choose(value);
                  }}
                  className="sr-only"
                  aria-describedby={errors.rating ? "rating-error" : undefined}
                />
                <span
                  aria-hidden
                  className="relative block size-10 transition-transform duration-200 group-hover:scale-110 motion-safe:group-active:scale-90 min-[360px]:size-11 md:size-12"
                >
                  <Star
                    strokeWidth={1.25}
                    className="text-muted/40 fill-surface absolute inset-0 size-full"
                  />
                  {idle && (
                    <Star
                      strokeWidth={1.25}
                      className="fill-walnut text-walnut animate-star-invite absolute inset-0 size-full"
                      style={{ animationDelay: `${i * 140}ms` }}
                    />
                  )}
                  {value <= shown && (
                    <Star
                      // A new key on each tap restarts the pop; hovering fills without it.
                      key={hover ? "hover" : `tap-${tap}`}
                      strokeWidth={1.25}
                      className={cn(
                        "fill-walnut text-walnut absolute inset-0 size-full",
                        !hover && tap > 0 && "animate-star-pop",
                      )}
                      style={!hover && tap > 0 ? { animationDelay: `${i * 60}ms` } : undefined}
                    />
                  )}
                  {!hover && tap > 0 && value === rating && rating >= 4 && (
                    <span
                      key={`burst-${tap}`}
                      className="border-walnut animate-star-burst absolute -inset-2 rounded-full border-2"
                      style={{ animationDelay: `${i * 60}ms` }}
                    />
                  )}
                </span>
                <span className="sr-only">
                  {value} {value === 1 ? "star" : "stars"}: {label}
                </span>
              </label>
            );
          })}
        </div>
        <p
          aria-live="polite"
          className={cn("text-body mt-3 h-6 font-medium", shown > 0 ? "text-walnut" : "text-muted")}
        >
          <span key={shown} className="animate-label-in inline-block">
            {shown > 0 ? RATING_LABELS[shown - 1] : "Tap a star"}
          </span>
        </p>
        {errors.rating && (
          <p id="rating-error" className="text-small text-danger mt-1">
            {errors.rating[0]}
          </p>
        )}
      </fieldset>

      <div className="grid gap-6 px-4 sm:px-6 md:grid-cols-2 md:px-10">
        <Field label="Your name" error={errors.name?.[0]}>
          <Input
            name="name"
            autoComplete="name"
            maxLength={REVIEW_NAME_MAX}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rahim Uddin"
          />
        </Field>
        <Field label="Which piece? (optional)" error={errors.productId?.[0]}>
          <Select name="productId" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">General review</option>
            {products.map((group) => (
              <optgroup key={group.category} label={group.category}>
                {group.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex flex-col gap-3 px-4 sm:px-6 md:px-10">
        <Field
          label="Your review"
          error={errors.message?.[0]}
          hint={`${message.trim().length}/${REVIEW_MESSAGE_MAX} · at least ${REVIEW_MESSAGE_MIN} characters`}
        >
          <Textarea
            name="message"
            rows={5}
            required
            maxLength={REVIEW_MESSAGE_MAX}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What did you love about your furniture or our service?"
          />
        </Field>
        <div className="flex flex-col gap-2.5">
          <p className="text-small text-ink-soft font-medium">Need a start?</p>
          <div className="flex flex-wrap gap-2">
            {REVIEW_PROMPTS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => addPrompt(p.text)}
                className="border-line bg-surface text-ink-soft hover:border-ink hover:text-ink focus-visible:focus-ring inline-flex h-10 items-center rounded-full border px-4 text-sm whitespace-nowrap transition-colors"
              >
                + {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bots fill every field; people never see this one. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <input ref={elapsed} type="hidden" name="elapsed" defaultValue="0" />
      {invite && <input type="hidden" name="invite" value={invite} />}

      {state && !state.ok && !state.fieldErrors && (
        <p role="alert" className="text-small text-danger px-4 sm:px-6 md:px-10">
          {state.error}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className="mx-4 w-auto sm:mx-6 md:mx-0 md:min-w-72 md:self-center"
      >
        {pending ? "Sending…" : "Share my review"}
      </Button>
    </form>
  );
}
