"use client";
// Showroom PIN (ADR-143) in Settings → Business. The first PIN needs the admin's own password;
// changing it needs the current PIN, so another admin login can't take it over.
import { useActionState, useEffect, useRef } from "react";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { setShowroomPinAction } from "@/server/actions/showroom-pin.actions";
import { FormMessage, fieldError } from "../FormMessage";
import { SubmitButton } from "../SubmitButton";

const PIN_INPUT = {
  type: "password",
  inputMode: "numeric",
  pattern: "[0-9]{6}",
  maxLength: 6,
  autoComplete: "off",
  required: true,
  className: "tracking-[0.3em]",
} as const;

export function ShowroomPinForm({ pinSet }: { pinSet: boolean }) {
  const [state, action] = useActionState(setShowroomPinAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-3">
        {pinSet ? (
          <Field label="Current PIN" error={fieldError(state, "currentPin")}>
            <Input name="currentPin" {...PIN_INPUT} />
          </Field>
        ) : (
          <Field label="Your admin password" error={fieldError(state, "adminPassword")}>
            <Input name="adminPassword" type="password" autoComplete="current-password" required />
          </Field>
        )}
        <Field label="New PIN" error={fieldError(state, "newPin")}>
          <Input name="newPin" {...PIN_INPUT} />
        </Field>
        <Field label="Confirm new PIN" error={fieldError(state, "confirmPin")}>
          <Input name="confirmPin" {...PIN_INPUT} />
        </Field>
      </div>
      <div>
        <SubmitButton>{pinSet ? "Change PIN" : "Set PIN"}</SubmitButton>
      </div>
    </form>
  );
}
