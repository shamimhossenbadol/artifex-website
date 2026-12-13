"use client";
// The Showroom lock screen (ADR-143). Shown instead of the report until this browser enters the
// 6-digit PIN; nothing from the report is loaded while it shows.
import { Lock } from "lucide-react";
import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { unlockShowroomAction } from "@/server/actions/showroom-pin.actions";
import { FormMessage, fieldError } from "../FormMessage";
import { SubmitButton } from "../SubmitButton";

export function ShowroomPinGate({ pinSet }: { pinSet: boolean }) {
  const [state, action] = useActionState(unlockShowroomAction, null);
  return (
    <div className="admin-card mx-auto mt-8 flex w-full max-w-sm flex-col items-center gap-5 p-6 text-center sm:mt-16 sm:p-8">
      <span className="bg-sand text-walnut flex size-14 items-center justify-center rounded-full">
        <Lock aria-hidden strokeWidth={1.5} className="size-6" />
      </span>
      <div>
        <h2 className="text-ink text-lg font-semibold tracking-tight">
          {pinSet ? "Showroom is locked" : "Set a Showroom PIN first"}
        </h2>
        <p className="text-small text-ink-soft mt-1.5">
          {pinSet
            ? "Enter the 6-digit PIN. It stays open on this browser for 8 hours or until you close it."
            : "The Showroom report is protected by a PIN. Create it in Settings, then come back."}
        </p>
      </div>
      {pinSet ? (
        <form action={action} className="flex w-full flex-col gap-4" noValidate>
          {/* Field errors show under the field; only other errors (none today) show here. */}
          <FormMessage state={state && !state.ok && !state.fieldErrors ? state : null} />
          <div className="text-left">
            <Field label="PIN" error={fieldError(state, "pin")}>
              <Input
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="off"
                autoFocus
                required
                className="text-center text-xl tracking-[0.5em]"
              />
            </Field>
          </div>
          <SubmitButton fullWidth size="lg" pendingText="Checking…">
            Unlock
          </SubmitButton>
        </form>
      ) : (
        <ButtonLink href="/admin/settings#showroom-pin" fullWidth size="lg">
          Set the PIN
        </ButtonLink>
      )}
    </div>
  );
}
