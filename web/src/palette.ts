import type { FoundationRow } from "./api";

/**
 * The colours the Plan, Foundations and the charts share: done is green, in progress blue, needs attention amber, long term
 * purple. These are fills (bars, icons); a percentage written in the same hue uses `statusInk`, which reads as text.
 */
export const STATUS_COLOR: Record<FoundationRow["status"], string> = { ok: "var(--d-green)", building: "var(--d-blue)", attention: "var(--d-orange)" };
export const BLUE = "var(--d-blue)";
export const LONG_TERM = "var(--d-purple)";

/** The bar colour for a foundation: its status, except the long-term goal while it is still in progress. */
export const barColor = (r: Pick<FoundationRow, "key" | "status">): string => (r.key === "fire" && r.status !== "ok" ? LONG_TERM : STATUS_COLOR[r.status]);

/** The same hue as a text colour: the data fills are too light to read as small text, so text uses the text tokens. */
const STATUS_INK: Record<FoundationRow["status"], string> = { ok: "var(--good-text)", building: "var(--accent)", attention: "var(--warn-ink)" };
export const statusInk = (r: Pick<FoundationRow, "key" | "status">): string => (r.key === "fire" && r.status !== "ok" ? "color-mix(in oklab, var(--d-purple) 60%, var(--ink))" : STATUS_INK[r.status]);
