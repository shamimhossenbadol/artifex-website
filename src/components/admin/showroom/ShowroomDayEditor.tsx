"use client";
// Correct a day's showroom counts (ADR-105): salesman + visitors rows. Saving replaces the day's
// list (the app merges; the admin sees and saves the whole day).
import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MAX_SHOWROOM_ENTRIES } from "@/lib/showroom";
import { saveShowroomDayAction } from "@/server/actions/showroom.actions";
import { useToast } from "../Toaster";

type Row = { key: number; salesman: string; visitors: string };
let nextKey = 1;

export function ShowroomDayEditor({
  date,
  entries,
  onDone,
}: {
  date: string;
  entries: { salesman: string; visitors: number }[];
  onDone: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>(() =>
    entries.length > 0
      ? entries.map((e) => ({ key: nextKey++, salesman: e.salesman, visitors: String(e.visitors) }))
      : [{ key: nextKey++, salesman: "", visitors: "" }],
  );
  const patch = (key: number, p: Partial<Row>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const save = () => {
    const filled = rows.filter((r) => r.salesman.trim() !== "" || r.visitors.trim() !== "");
    const bad = filled.find((r) => !/^\d{1,5}$/.test(r.visitors.trim()));
    if (bad) {
      setError("Visitors must be a whole number for every salesman.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveShowroomDayAction({
        date,
        entries: filled.map((r) => ({ salesman: r.salesman, visitors: Number(r.visitors) })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Showroom counts saved.");
      router.refresh();
      onDone();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <li key={row.key} className="flex items-center gap-2">
            <Input
              value={row.salesman}
              onChange={(e) => patch(row.key, { salesman: e.target.value })}
              aria-label={`Salesman ${i + 1}`}
              placeholder="Salesman"
              maxLength={60}
              className="min-w-0 flex-1"
            />
            <Input
              value={row.visitors}
              onChange={(e) => patch(row.key, { visitors: e.target.value })}
              aria-label={`Visitors for ${row.salesman || `salesman ${i + 1}`}`}
              placeholder="0"
              inputMode="numeric"
              maxLength={5}
              className="w-24 shrink-0 text-right tabular-nums"
            />
            <button
              type="button"
              onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
              className="text-ink-soft hover:text-ink inline-flex size-11 shrink-0 items-center justify-center"
            >
              <X aria-hidden strokeWidth={1.5} className="size-4" />
              <span className="sr-only">Remove {row.salesman || `salesman ${i + 1}`}</span>
            </button>
          </li>
        ))}
      </ol>
      {error && (
        <p className="text-small text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={rows.length >= MAX_SHOWROOM_ENTRIES}
          onClick={() => setRows([...rows, { key: nextKey++, salesman: "", visitors: "" }])}
        >
          <Plus aria-hidden strokeWidth={1.5} className="size-4" />
          Add salesman
        </Button>
        <span className="flex-1" />
        <Button type="button" variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save day"}
        </Button>
      </div>
    </div>
  );
}
