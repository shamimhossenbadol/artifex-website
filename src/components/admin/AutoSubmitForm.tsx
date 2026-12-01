"use client";
// A plain GET filter form that applies itself (ADR-093): picking from a dropdown submits at once,
// and the search box submits on Enter. Without JavaScript it is still a normal form (Enter submits).
import type { ComponentProps } from "react";

export function AutoSubmitForm(props: ComponentProps<"form">) {
  return (
    <form
      {...props}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit();
      }}
    />
  );
}
