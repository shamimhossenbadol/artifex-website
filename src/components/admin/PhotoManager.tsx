"use client";
// Photo manager (07 §4) for product photos and hero slides (ADR-039): drag & drop or pick several
// files; each is shrunk in the browser and uploaded in its own request (low memory on shared
// hosting, ADR-058), two at a time, retried if the request fails, with a status per file. Saved
// photos can be reordered, described (alt text), deleted and, where the owner supports it, set as
// the main photo. Changes save immediately.
import { ArrowDown, ArrowUp, Check, ImageUp, Loader2, Star, TriangleAlert, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type DragEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { ActionResult } from "@/lib/action-result";
import { MAX_ORIGINAL_BYTES, UPLOAD_QUALITIES, sendImageWithRetry } from "@/lib/prepare-upload";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "./ConfirmButton";
import { useToast } from "./Toaster";

export type ManagedPhoto = { id: number; path: string; alt: string; isPrimary?: boolean };

/** Server actions for one kind of photo; each checks requireAdmin itself. */
export type PhotoActions = {
  upload: (file: File) => Promise<ActionResult<unknown>>;
  setAlt: (id: number, alt: string) => Promise<ActionResult>;
  move: (id: number, direction: "up" | "down") => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
  /** Omit when there is no main photo (hero slides). */
  setPrimary?: (id: number) => Promise<ActionResult>;
};

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
const CONCURRENCY = 2;

type QueueItem = {
  key: number;
  name: string;
  status: "waiting" | "uploading" | "done" | "failed";
  /** 1 on the first try; 2–3 while retrying after the request didn't get through (ADR-058). */
  attempt?: number;
  error?: string;
};

/** Shrinks and re-encodes in the browser, uploads, and retries if the request didn't get through. */
async function uploadWithRetry(
  original: File,
  upload: PhotoActions["upload"],
  onAttempt: (attempt: number) => void,
): Promise<ActionResult<unknown>> {
  const delivery = await sendImageWithRetry(original, upload, onAttempt);
  return delivery.ok ? delivery.result : { ok: false, error: delivery.message };
}

let nextKey = 1;

const ICON_BUTTON =
  "text-ink-soft hover:text-ink inline-flex size-11 items-center justify-center disabled:opacity-30";

export function PhotoManager({
  images,
  max,
  actions,
  limitMessage,
  emptyMessage,
  deleteDescription,
  aspect = "aspect-[4/3]",
  itemLabel = "photo",
  slidePreview = false,
  ready = false,
}: {
  images: ManagedPhoto[];
  max: number;
  actions: PhotoActions;
  /** Shown when more files are chosen than there is room for. */
  limitMessage: string;
  emptyMessage: string;
  deleteDescription: string;
  /** Thumbnail shape, close to how the photo is shown on the site. */
  aspect?: string;
  /** What one image is called in labels and the number badge ("photo", "slide"). */
  itemLabel?: string;
  /**
   * Hero slides (ADR-141): a numbered badge on each image and a soft shade over the top strip,
   * where the desktop menu sits over the slider (ADR-135).
   */
  slidePreview?: boolean;
  /**
   * The item was just created (ADR-136): bring the upload into view, highlight it and focus
   * "Choose photos", so one click or Enter opens the file picker. (Browsers only open a file picker
   * from a click or key press, so it can't open by itself.)
   */
  ready?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    const zone = chooseRef.current;
    zone?.scrollIntoView({ block: "center" });
    zone?.querySelector("button")?.focus({ preventScroll: true });
  }, [ready]);

  const uploading = queue.some((q) => q.status === "waiting" || q.status === "uploading");
  const room =
    max - images.length - queue.filter((q) => q.status !== "failed" && q.status !== "done").length;

  const setItem = (key: number, patch: Partial<QueueItem>) =>
    setQueue((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  async function enqueue(files: File[]) {
    if (files.length === 0) return;
    const accepted: { file: File; item: QueueItem }[] = [];
    const rejected: QueueItem[] = [];
    for (const file of files) {
      const item: QueueItem = { key: nextKey++, name: file.name, status: "waiting" };
      if (!ACCEPT.includes(file.type)) {
        rejected.push({ ...item, status: "failed", error: "Use a JPEG, PNG or WebP image." });
      } else if (file.size > MAX_ORIGINAL_BYTES) {
        rejected.push({ ...item, status: "failed", error: "Images must be 40 MB or smaller." });
      } else if (accepted.length >= room) {
        rejected.push({ ...item, status: "failed", error: limitMessage });
      } else {
        accepted.push({ file, item });
      }
    }
    setQueue((items) => [
      ...items.filter((i) => i.status !== "done"),
      ...accepted.map((a) => a.item),
      ...rejected,
    ]);

    // Two workers pull from the list, so at most two uploads run at once (07 §4).
    let next = 0;
    let added = 0;
    const worker = async () => {
      while (next < accepted.length) {
        const { file, item } = accepted[next++]!;
        setItem(item.key, { status: "uploading" });
        const result = await uploadWithRetry(file, actions.upload, (attempt) =>
          setItem(item.key, { status: "uploading", attempt }),
        );
        if (result.ok) {
          added++;
          setItem(item.key, { status: "done" });
        } else {
          setItem(item.key, { status: "failed", error: result.error });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, accepted.length) }, worker));
    if (added > 0) {
      toast.success(added === 1 ? "Photo uploaded." : `${added} photos uploaded.`);
      router.refresh();
    }
  }

  function run(task: () => Promise<ActionResult>) {
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await task();
      } catch {
        result = { ok: false, error: "Something went wrong. Please try again." };
      }
      if (!result.ok) toast.error(result.error);
      else if (result.message) toast.success(result.message);
      // A successful action re-renders this page in its own response (ADR-109).
      if (!result.ok) router.refresh();
    });
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void enqueue(Array.from(event.dataTransfer.files));
  }

  return (
    <div className="flex flex-col gap-5" data-guard-ignore>
      <div
        ref={chooseRef}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-8 text-center transition-colors",
          dragging
            ? "border-ink bg-sand"
            : ready
              ? "border-walnut bg-sand border-solid"
              : "border-line bg-bg",
        )}
      >
        <ImageUp aria-hidden strokeWidth={1.5} className="text-walnut size-8" />
        {ready && <p className="text-ink font-semibold">Saved. Now add the photos.</p>}
        <p className="text-ink-soft">
          Drag photos here, or <span className="sr-only">use the button to </span>choose them from
          your device.
        </p>
        <Button
          type="button"
          variant="secondary"
          disabled={room <= 0}
          onClick={() => inputRef.current?.click()}
        >
          Choose photos
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT.join(",")}
          multiple
          hidden
          onChange={(e) => {
            void enqueue(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <p className="text-small text-muted">
          JPEG, PNG or WebP, up to 40 MB each (resized before upload) · {images.length}/{max}{" "}
          {itemLabel}s
        </p>
      </div>

      {queue.length > 0 && (
        <ul className="flex flex-col gap-1" aria-live="polite" aria-label="Uploads">
          {queue.map((item) => (
            <li key={item.key} className="text-small flex items-center gap-2">
              {item.status === "uploading" && (
                <Loader2 aria-hidden strokeWidth={1.5} className="size-4 animate-spin" />
              )}
              {item.status === "waiting" && (
                <span className="text-muted size-4 text-center">…</span>
              )}
              {item.status === "done" && (
                <Check aria-hidden strokeWidth={1.5} className="text-success size-4" />
              )}
              {item.status === "failed" && (
                <TriangleAlert aria-hidden strokeWidth={1.5} className="text-danger size-4" />
              )}
              <span className="text-ink min-w-0 truncate">{item.name}</span>
              <span className={item.status === "failed" ? "text-danger" : "text-muted"}>
                {item.status === "waiting" && "Waiting"}
                {item.status === "uploading" &&
                  ((item.attempt ?? 1) > 1
                    ? `Retrying (try ${item.attempt} of ${UPLOAD_QUALITIES.length})…`
                    : "Uploading…")}
                {item.status === "done" && "Uploaded"}
                {item.status === "failed" && item.error}
              </span>
              {item.status === "failed" && (
                <button
                  type="button"
                  onClick={() => setQueue((q) => q.filter((i) => i.key !== item.key))}
                  className="text-muted hover:text-ink inline-flex size-8 items-center justify-center"
                >
                  <X aria-hidden strokeWidth={1.5} className="size-4" />
                  <span className="sr-only">Dismiss</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {images.length === 0 ? (
        <p className="text-muted">{emptyMessage}</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2" aria-busy={pending || uploading}>
          {images.map((image, index) => (
            <ImageRow
              key={image.id}
              image={image}
              index={index}
              count={images.length}
              disabled={pending}
              run={run}
              actions={actions}
              aspect={aspect}
              itemLabel={itemLabel}
              slidePreview={slidePreview}
              deleteDescription={deleteDescription}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function ImageRow({
  image,
  index,
  count,
  disabled,
  run,
  actions,
  aspect,
  itemLabel,
  slidePreview,
  deleteDescription,
}: {
  image: ManagedPhoto;
  index: number;
  count: number;
  disabled: boolean;
  run: (task: () => Promise<ActionResult>) => void;
  actions: PhotoActions;
  aspect: string;
  itemLabel: string;
  slidePreview: boolean;
  deleteDescription: string;
}) {
  const [alt, setAlt] = useState(image.alt);
  const label = `${itemLabel} ${index + 1}`;
  const changed = alt.trim() !== image.alt;

  return (
    <li className="border-line flex flex-col gap-3 rounded-md border p-3">
      <div className={cn("bg-sand relative overflow-hidden rounded-sm", aspect)}>
        <Image
          src={image.path}
          alt=""
          fill
          sizes="(min-width: 640px) 20rem, 100vw"
          className="object-cover"
        />
        {slidePreview && (
          <>
            {/* The desktop menu sits over this strip (ADR-135): keep it calm. */}
            <div
              aria-hidden
              className="from-ink/45 absolute inset-x-0 top-0 h-[12%] bg-gradient-to-b to-transparent"
            />
            <span className="bg-ink/75 text-bg absolute bottom-2 left-2 rounded-full px-2.5 py-1 text-xs font-medium tracking-wide">
              Slide {index + 1}
            </span>
          </>
        )}
        {image.isPrimary && (
          <Badge variant="new" className="absolute top-2 left-2">
            Main photo
          </Badge>
        )}
      </div>
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-small text-ink-soft font-medium">Description (alt text)</span>
          <Input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={160} required />
        </label>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !changed || alt.trim() === ""}
          onClick={() => run(() => actions.setAlt(image.id, alt))}
        >
          Save
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex">
          <button
            type="button"
            disabled={disabled || index === 0}
            onClick={() => run(() => actions.move(image.id, "up"))}
            className={ICON_BUTTON}
          >
            <ArrowUp aria-hidden strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Move {label} earlier</span>
          </button>
          <button
            type="button"
            disabled={disabled || index === count - 1}
            onClick={() => run(() => actions.move(image.id, "down"))}
            className={ICON_BUTTON}
          >
            <ArrowDown aria-hidden strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Move {label} later</span>
          </button>
          {actions.setPrimary && !image.isPrimary && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => run(() => actions.setPrimary!(image.id))}
              className="text-small text-ink-soft hover:text-ink inline-flex min-h-11 items-center gap-1 px-2"
            >
              <Star aria-hidden strokeWidth={1.5} className="size-4" />
              Set as main photo
            </button>
          )}
        </div>
        <ConfirmButton
          variant="ghost"
          disabled={disabled}
          title={`Delete ${label}?`}
          description={deleteDescription}
          onConfirm={() => run(() => actions.remove(image.id))}
        >
          Delete
        </ConfirmButton>
      </div>
    </li>
  );
}
