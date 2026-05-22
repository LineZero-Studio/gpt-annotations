import { runAdapterHealthCheck } from "../lib/chatgpt-dom";
import { emitToSidePanel } from "./sp-cs-host";

/**
 * Story 04-03: surface adapter assumption failures to the side panel so
 * the user sees a non-blocking "extension may need an update" banner
 * instead of silently broken Alt-clicks.
 */

let lastOk: boolean | null = null;

export function runAndReportHealthCheck(): void {
  const result = runAdapterHealthCheck();
  if (lastOk === result.ok && !result.ok) return; // don't re-spam failures
  lastOk = result.ok;
  const failingChecks = Object.entries(result.details)
    .filter(([, v]) => !v.ok)
    .map(([k]) => k);
  emitToSidePanel({
    type: "adapter-health",
    ok: result.ok,
    failingChecks,
  });
}
