"use client";
// Runs the daily sales bump (ADR-132) once when the admin panel opens. The server decides whether
// today's bump is still due, so opening the panel many times a day changes nothing. Renders nothing.
import { useEffect } from "react";
import { dailySalesBumpAction } from "@/server/actions/sales-activity.actions";

let sent = false; // once per page load, even under Strict Mode's double effect

export function DailySalesBump() {
  useEffect(() => {
    if (sent) return;
    sent = true;
    dailySalesBumpAction().catch(() => {
      // Logged on the server; nothing to show the admin.
    });
  }, []);
  return null;
}
