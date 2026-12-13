"use client";
// "Lock now" on the Showroom report (ADR-143): forgets this browser's unlock straight away.
import { Lock } from "lucide-react";
import { useTransition } from "react";
import { lockShowroomAction } from "@/server/actions/showroom-pin.actions";

export function LockShowroomButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(async () => void (await lockShowroomAction()))}
      className="focus-visible:focus-ring text-small text-ink-soft hover:text-ink inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 disabled:opacity-60"
    >
      <Lock aria-hidden strokeWidth={1.5} className="size-4" />
      Lock now
    </button>
  );
}
