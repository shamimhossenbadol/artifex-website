"use client";
// A GET filter form that applies itself (ADR-093) and loads in place (ADR-109): picking from a
// dropdown submits at once, the search box submits on Enter, and the page doesn't reload. Without
// JavaScript it is still a normal form (Enter submits).
import type { ComponentProps } from "react";
import { SoftGetForm } from "./SoftNav";

export function AutoSubmitForm(props: ComponentProps<typeof SoftGetForm>) {
  return <SoftGetForm autoSubmit {...props} />;
}
